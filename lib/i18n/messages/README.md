# Translations

`es.json`, `de.json`, `ru.json` and `zh.json` map each English source text (`t("…")`) to its translation. `test/unit/i18n/coverage.test.ts` fails when a text has no translation.

## New texts: use fragments (since 23 Dec 2026)

A pull request that adds texts should not append them to the four big files, where every open pull request clashes. Instead:

```
lib/i18n/messages/es.d/<name>.json
lib/i18n/messages/de.d/<name>.json
lib/i18n/messages/ru.d/<name>.json
lib/i18n/messages/zh.d/<name>.json
```

- `<name>`: lower-case letters, digits, `.`, `-` and `_` (your branch name with `/` turned into `-`).
- The same file name and the same keys in the four languages.
- A flat object: `{ "English text": "translation" }`.
- A text that is already translated anywhere must not be given again. The base file always wins, and `test/unit/i18n/fragments.test.ts` fails on a clash.

In a test, read a whole dictionary with `readDictionary('es')` from `lib/i18n/fragments.ts`, never the base file alone.

The app merges the base file and its fragments on the server (`loadMessages` in `lib/i18n/server.ts`). To move the fragments back into the base files, in its own pull request: `node scripts/i18n/fold.mjs` (dry run), then `node scripts/i18n/fold.mjs --write`.
