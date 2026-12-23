/**
 * app/fonts.ts: the typefaces of Ledger Chat, served from our own site (no request to a third party, and none while
 * building). Martel for what is said large; Geist for everything that is read or pressed; Geist Mono for addresses,
 * hashes and ciphertext. They are the open stand-ins Aztec Network names for ABC Arizona Text and ABC Oracle
 * (https://aztec.network/media, docs/design/BRAND.md). Licences: app/fonts/LICENSES.txt.
 *
 * Only the Latin files are fetched ahead. The others arrive when a page has letters that need them: each says which
 * letters it covers, so an English page never downloads Cyrillic.
 */
import localFont from 'next/font/local';

// next/font reads this file without running it, so the ranges are written out in each one.
const text = localFont({ src: './fonts/geist-latin.woff2', weight: '100 900', variable: '--geist', display: 'swap', adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }] });
const textExt = localFont({ src: './fonts/geist-latin-ext.woff2', weight: '100 900', variable: '--geist-ext', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF' }] });
const textCyr = localFont({ src: './fonts/geist-cyrillic.woff2', weight: '100 900', variable: '--geist-cyr', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' }] });
const display = localFont({ src: './fonts/martel-latin.woff2', weight: '400', variable: '--martel', display: 'swap', adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }] });
const displayExt = localFont({ src: './fonts/martel-latin-ext.woff2', weight: '400', variable: '--martel-ext', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF' }] });
const code = localFont({ src: './fonts/geist-mono-latin.woff2', weight: '100 900', variable: '--geist-mono', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }] });
const codeExt = localFont({ src: './fonts/geist-mono-latin-ext.woff2', weight: '100 900', variable: '--geist-mono-ext', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF' }] });
const codeCyr = localFont({ src: './fonts/geist-mono-cyrillic.woff2', weight: '100 900', variable: '--geist-mono-cyr', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' }] });

/** Goes on <html>. The families are put together in app/ledger-tokens.css: --font-text, --font-display, --font-code. */
export const fontVariables = [text, textExt, textCyr, display, displayExt, code, codeExt, codeCyr].map((f) => f.variable).join(' ');
export const textFont = text;
