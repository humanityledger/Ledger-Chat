# Draft issue for the ZKPassport SDK (not sent)

**Title:** `@zkpassport/sdk` ESM build cannot be loaded by Node when the package is external (verify() unreachable on the server)

**What happens.** In a Next.js 15 server route with `@zkpassport/sdk` marked external, `await import('@zkpassport/sdk')` throws under Node 22, so server-side `verify()` never runs. The ESM build is written for bundlers: it imports `buffer/`, imports JSON without an import attribute, and uses named imports from CommonJS packages.

**Reproduce.** Node 22, a plain `.mjs` file: `import('@zkpassport/sdk').then(m => console.log(typeof m.ZKPassport))`. It fails; `createRequire(import.meta.url)('@zkpassport/sdk')` (the CommonJS build) loads and `verify()` runs end to end.

**Workaround we use.** Load the CommonJS build with `createRequire` at run time, outside the bundler.

**Related.** The local verifier (bb.js) writes its CRS under `$HOME/.bb-crs`; in containers whose user has no writable home it fails with `Permission denied` and falls back to the hosted verifier silently. A clearer error, or an option for the CRS path, would help.

Versions: `@zkpassport/sdk` as pinned in our `package.json`, Node 22, Next.js 15.5.
