# Is the web that people run the one of this repository?

A web page is given again every time it is opened. Whoever controls the server could give one person another program, and reading the code on GitHub would not show it. This is how somebody else can find out.

## What there is (25 December 2026)

1. **Each build writes the list of what it gives to a browser**: `/.well-known/ledgerchat-release.json`, open to everybody. It has every file with its SHA-256, one number for all of them (the *root*), the commit, and the values that a build reads from outside. A value is published only when the browser already has it, or it is an on/off word; of any other, only its name.
2. **Anybody can look**, with Node.js 22 and nothing else:

   ```sh
   node scripts/repro/check-site.mjs https://ledgerchat.org
   ```

   It downloads every file, compares it with the list, and looks in the public pages for a script that is not in it.
3. **Anybody can build it again** and compare, which is the part that a server cannot fake:

   ```sh
   git clone https://github.com/humanityledger/Ledger-Chat /app && cd /app
   git checkout <the commit that check-site.mjs prints>
   npm ci --legacy-peer-deps
   node scripts/repro/rebuild.mjs https://ledgerchat.org
   ```

   The folder matters: Next.js numbers the modules of each page by their full path. The list says which one, and `rebuild.mjs` stops in any other.

4. **GitHub does it every night** (workflow «Same build again»): it takes the commit of the site, only if it is of `main`, builds it and compares. The log of that run is written by GitHub and not by us. The same workflow builds a commit twice, in two computers, when the build or these programs change.

## What it does not catch

- **A lie to one person.** The checks ask from GitHub or from your computer. A server that recognises them can give them the good files and give you others. Run `check-site.mjs` from your own network, and compare the root with the one of the nightly run.
- **What is written inside a page.** The scripts of the page itself change with each visit and are not in the list. The Content Security Policy of the server limits them, and it is the server that sends it.
- **Scripts that only people who are signed in can load.** `check-site.mjs` names them. Their hash is in the list, and building again covers it.
- **Files of other sites.** The page can load them only from the places of that policy.
- **A bad commit.** Equal files say that the site runs this code, not that this code is right.

An app that is installed, or a browser extension that knows the root, closes the first two. Neither exists yet.

## When the two builds differ

`rebuild.mjs` names the files. The usual reasons: another Node.js (the list says which one), or a value that the list does not show. `scripts/repro/hash-build.mjs` still compares the whole of two builds, server included.

`HL_BUILD_ID` and `HL_BUILD_EPOCH` are only for building a release again. Never set them in a deploy.
