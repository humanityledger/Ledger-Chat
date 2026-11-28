// Fallback until `npm install` adds @zkpassport/sdk (package.json pins it). TypeScript resolves the
// real package first when it is installed; lib/personhood/* reads the module as `any` either way.
declare module '@zkpassport/sdk';
