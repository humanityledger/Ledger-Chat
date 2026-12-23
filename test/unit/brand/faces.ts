import { readdirSync } from 'node:fs';
export const fontFaceIds = () => readdirSync('app/fonts').filter((f) => f.endsWith('.woff2')).map((f) => `app/fonts/${f}`);
