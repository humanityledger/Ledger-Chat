#!/bin/sh
# Ledger Chat Agent for macOS and Linux:  curl -fsSL @@ORIGIN@@/agent/install.sh | sh
#
# Installs, for this user only and without administrator rights:
#   ~/.local/share/ledgerchat-agent   the agent @@VERSION@@ and its own Node.js @@NODE@@ (yours, if any, is not touched)
#   ~/.local/bin/ledgerchat-agent     the command
#   an icon called "Ledger Chat Agent"     ~/Applications on macOS, the applications menu on Linux
# Everything it downloads is checked before it is used: Node.js (nodejs.org) and the agent (@@ORIGIN@@) against
# the SHA-256 below, each library (registry.npmjs.org) against the agent's lock file.
# To remove it, delete those three. What it saves about you is in ~/.ledgerchat-agent.
set -eu

ORIGIN='@@ORIGIN@@'
VERSION='@@VERSION@@'
TAR_SHA='@@TAR_SHA@@'
NODE='@@NODE@@'
case "$ORIGIN" in http://*) proto='=https,http' ;; *) proto='=https' ;; esac # http only when testing this file

# es|ro|en, from the language of the system
say() {
  case "${LC_ALL:-${LC_MESSAGES:-${LANG:-en}}}" in es*) printf '%s\n' "$1" ;; ro*) printf '%s\n' "$2" ;; *) printf '%s\n' "$3" ;; esac
}
fail() { say "$1" "$2" "$3" >&2; exit 1; }
sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d ' ' -f 1; }
get() { # url file sha256
  curl -fsSL --proto "$proto" --retry 3 -o "$2" "$1" || fail "No se ha podido descargar $1" "Nu s-a putut descărca $1" "Could not download $1"
  [ "$(sum "$2")" = "$3" ] || fail "La descarga no es la esperada y no se ha usado: $1. Vuelve a intentarlo en un minuto." "Descărcarea nu este cea așteptată și nu a fost folosită: $1. Încearcă din nou peste un minut." "The download is not the expected one and was not used: $1. Try again in a minute."
}

main() {
  [ "$(id -u)" != 0 ] || [ -n "${LEDGERCHAT_ALLOW_ROOT:-}" ] || fail 'Ejecútalo sin sudo: se instala solo para tu usuario.' 'Rulează-l fără sudo: se instalează doar pentru utilizatorul tău.' 'Run it without sudo: it installs for your user only.'
  case "$(uname -m)" in x86_64|amd64) arch=x64 ;; arm64|aarch64) arch=arm64 ;; *) arch=none ;; esac
  case "$(uname -s)" in Darwin) os=darwin ;; Linux) os=linux ;; *) os=none ;; esac
  # A terminal under Rosetta says x86_64 on an Apple Silicon Mac.
  if [ "$os" = darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ]; then arch=arm64; fi
  plat="$os-$arch"
  if [ "$plat" = linux-x64 ] && ls /lib/ld-musl-* >/dev/null 2>&1; then plat=linux-x64-musl; fi
  case "$plat" in
@@NODE_CASES@@
    *) fail "Este sistema no está preparado: $plat" "Acest sistem nu este pregătit: $plat" "This system is not supported: $plat" ;;
  esac

  base="$HOME/.local/share/ledgerchat-agent"
  here="$base/versions/$VERSION-$(printf '%.12s' "$TAR_SHA")"
  mkdir -p "$base/versions" "$HOME/.local/bin"
  tmp="$(mktemp -d "$base/tmp.XXXXXX")"
  trap 'rm -rf "$tmp"' EXIT
  trap 'exit 1' INT TERM HUP

  if [ ! -f "$here/ready" ]; then
    say 'Descargando Ledger Chat Agent. Son unos 250 MB: puede tardar unos minutos.' 'Se descarcă Ledger Chat Agent. Sunt aproximativ 250 MB: poate dura câteva minute.' 'Downloading Ledger Chat Agent. It is about 250 MB: it can take a few minutes.'
    get "$ORIGIN/agent/ledgerchat-agent.tar" "$tmp/agent.tar" "$TAR_SHA"
    get "https://nodejs.org/dist/v$NODE/node-v$NODE-$plat.tar.gz" "$tmp/node.tar.gz" "$node_sha"
    mkdir "$tmp/new" "$tmp/new/node" "$tmp/new/app"
    tar -xzf "$tmp/node.tar.gz" -C "$tmp/new/node" --strip-components 1
    tar -xf "$tmp/agent.tar" -C "$tmp/new/app"
    (cd "$tmp/new/app" && PATH="$tmp/new/node/bin:$PATH" "$tmp/new/node/bin/node" "$tmp/new/node/lib/node_modules/npm/bin/npm-cli.js" ci --omit=dev --ignore-scripts --no-audit --no-fund --no-update-notifier --loglevel=error --registry=https://registry.npmjs.org/ --cache="$tmp/npm")
    "$tmp/new/node/bin/node" "$tmp/new/app/installer/prune.mjs" "$tmp/new/app"
    "$tmp/new/node/bin/node" "$tmp/new/app/bin/ledgerchat-agent.js" check-install
    : > "$tmp/new/ready"
    rm -rf "$here"
    mv "$tmp/new" "$here"
  fi

  # The command first, whole or not at all; then the versions nobody points to any more.
  cat > "$tmp/cmd" <<END
#!/bin/sh
export LEDGERCHAT_LAUNCHER="\$HOME/.local/bin/ledgerchat-agent"
exec "\$HOME/.local/share/ledgerchat-agent/versions/${here##*/}/node/bin/node" "\$HOME/.local/share/ledgerchat-agent/versions/${here##*/}/app/bin/ledgerchat-agent.js" "\$@"
END
  chmod 755 "$tmp/cmd"
  mv -f "$tmp/cmd" "$HOME/.local/bin/ledgerchat-agent"
  for old in "$base"/versions/*; do [ "$old" = "$here" ] || rm -rf "$old"; done

  if [ "$os" = darwin ]; then
    mkdir -p "$HOME/Applications"
    printf '#!/bin/sh\nexec "$HOME/.local/bin/ledgerchat-agent" start\n' > "$HOME/Applications/Ledger Chat Agent.command"
    chmod 755 "$HOME/Applications/Ledger Chat Agent.command"
    rm -f "$HOME/Applications/Ledger Agent.command" # its name until 3.3.0
  else
    apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
    mkdir -p "$apps"
    printf '[Desktop Entry]\nType=Application\nName=Ledger Chat Agent\nExec="%s" start\nIcon=%s\nTerminal=true\nCategories=Network;\n' "$HOME/.local/bin/ledgerchat-agent" "$here/app/installer/icon.png" > "$apps/ledgerchat-agent.desktop"
  fi
  say 'Instalado. La próxima vez, ábrelo con el icono «Ledger Chat Agent».' 'Instalat. Data viitoare, deschide-l cu pictograma „Ledger Chat Agent”.' 'Installed. Next time, open it with the "Ledger Chat Agent" icon.'

  rm -rf "$tmp"
  # The script arrives through a pipe, so the questions need the terminal itself.
  if [ -z "${LEDGERCHAT_NO_START:-}" ] && (: < /dev/tty) 2>/dev/null; then exec "$HOME/.local/bin/ledgerchat-agent" start < /dev/tty; fi
}

# Called on the last line: a script cut off half way does nothing.
main
