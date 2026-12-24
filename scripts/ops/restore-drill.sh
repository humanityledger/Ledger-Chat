#!/usr/bin/env bash
# scripts/ops/restore-drill.sh: proves that a copy can be restored, by destroying the original (docs/runbooks/backup.md).
#
#   DRILL_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/drill bash scripts/ops/restore-drill.sh
#
# Only against a database on this machine: any other host is refused, and there is no option to skip that. It copies the
# database, takes the fingerprint of every table, DROPS the database, restores the copy and compares. It also restores a
# copy cut in half, which has to be noticed. With DRILL_HEALTH_URL it asks an app that uses that database if it is well.
set -euo pipefail
URL="${DRILL_DATABASE_URL:?DRILL_DATABASE_URL is missing}"
[[ "$URL" =~ ^postgres(ql)?://([^@/]*@)?(127\.0\.0\.1|localhost|\[::1\])(:[0-9]+)?/([a-z_][a-z0-9_]*)$ ]] || { echo "drill: only a database on this machine (127.0.0.1 or localhost), and a plain name." >&2; exit 2; }
DB="${BASH_REMATCH[5]}"; [[ "$DB" =~ ^(postgres|template0|template1)$ ]] && { echo "drill: not that database." >&2; exit 2; }
ADMIN="${URL%/*}/postgres"; WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
now() { date +%s%3N; }; took() { echo "$(( ($(now) - $1) / 1000 )).$(( ($(now) - $1) % 1000 / 100 )) s"; }

# One line per table: name, rows, and a sum that changes if any value of any row does. Then what surrounds them.
fingerprint() {
  run "$URL" -At -c "select format('select %L, count(*), coalesce(sum(hashtextextended(t::text, 0)), 0) from %I.%I t;', relname, nspname, relname) from pg_class c join pg_namespace n on n.oid = relnamespace where relkind = 'r' and nspname = 'public' order by relname" | run "$URL" -At
  run "$URL" -At -c "select 'index', indexdef from pg_indexes where schemaname = 'public' order by 2" -c "select 'constraint', conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace order by 2, 3, 4" -c "select 'sequence', sequencename, last_value from pg_sequences where schemaname = 'public' order by 2"
}
recreate() { run "$ADMIN" -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid()" >/dev/null; run "$ADMIN" -c "drop database if exists \"$DB\"" -c "create database \"$DB\""; }

SIZE="$(run "$URL" -At -c "select pg_size_pretty(pg_database_size(current_database()))")"
t=$(now); pg_dump "$URL" --format=custom --no-owner --no-acl --file="$WORK/copy.dump"; COPY="$(took "$t")"
fingerprint > "$WORK/before"; TABLES="$(grep -cvE '^(index|constraint|sequence)\|' "$WORK/before" || true)"; ROWS="$(awk -F'|' '$1!="index"&&$1!="constraint"&&$1!="sequence"{n+=$2} END{print n+0}' "$WORK/before")"
[ "$ROWS" -gt 0 ] || { echo "drill: the database is empty; an empty copy proves nothing." >&2; exit 2; }
echo "drill: $SIZE, $TABLES tables, $ROWS rows; copied in $COPY ($(du -h "$WORK/copy.dump" | cut -f1), sha256 $(sha256sum "$WORK/copy.dump" | cut -c1-16)…)"

# A copy that was cut: the restore has to fail, or somebody would believe in half a database.
head -c "$(( $(stat -c %s "$WORK/copy.dump") / 2 ))" "$WORK/copy.dump" > "$WORK/half.dump"
recreate
if pg_restore --exit-on-error --no-owner --no-acl -d "$URL" "$WORK/half.dump" >/dev/null 2>&1; then echo "drill: FAILED, half a copy was restored without a complaint." >&2; exit 1; fi
echo "drill: half a copy is refused"

recreate; t=$(now); pg_restore --exit-on-error --no-owner --no-acl --jobs="${DRILL_JOBS:-4}" -d "$URL" "$WORK/copy.dump"; RESTORE="$(took "$t")"
t=$(now); fingerprint > "$WORK/after"
if ! diff "$WORK/before" "$WORK/after" > "$WORK/diff"; then echo "drill: FAILED, the restored database is not the same:" >&2; head -20 "$WORK/diff" >&2; exit 1; fi
echo "drill: restored in $RESTORE and identical, table by table (checked in $(took "$t"))"
if [ -n "${DRILL_HEALTH_URL:-}" ]; then
  for _ in $(seq 60); do BODY="$(curl -fsS --max-time 5 "$DRILL_HEALTH_URL" 2>/dev/null || true)"; [[ "$BODY" == *'"ok":true'* ]] && break; sleep 1; done
  [[ "$BODY" == *'"ok":true'* ]] || { echo "drill: FAILED, the app is not well on the restored database: ${BODY:0:200}" >&2; exit 1; }
  echo "drill: the app is well on it"
fi
echo "| $(date -u +%F) | local, invented data | $SIZE, $ROWS rows | $COPY | $RESTORE | identical$([ -n "${DRILL_HEALTH_URL:-}" ] && echo ', app well') |"
