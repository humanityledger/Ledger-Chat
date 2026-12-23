/**
 * The field behind the public pages: the texture of the brand (app/brand.css, scripts/brand/cipher.mjs), a conversation as
 * the network that carries it sees it. It says what the product does, it is one static background, and paper closes over
 * it where the words are.
 *
 * Until 23 Dec 2026 it was the guilloche of the identity card, which now stays on the card.
 */
import React from 'react';
import m from './immersive.module.css';

export function AmbientField() {
  return <div className={`${m.ambient} brand-cipher`} aria-hidden="true" />;
}
