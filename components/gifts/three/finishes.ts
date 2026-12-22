/** The six finishes of each gift, from the most to the least common. The order is the one on chain. */
import type { Finish } from './studio';

const f = (name: string, main: string, second: string, detail: string, metal: string, glow: string): Finish => ({ name, main, second, detail, metal, glow });
export const FINISHES: Readonly<Record<'letter' | 'globe' | 'heart' | 'owl' | 'crossing', readonly Finish[]>> = {
  //            name          paper      folds      lining     gold       wax
  letter: [f('Ivory', '#f6ecd9', '#ead9bd', '#7d1f2d', '#e9b04a', '#b3121f'), f('Rose', '#f7c9cf', '#ecabb6', '#8c2748', '#f0b678', '#a50f46'), f('Midnight', '#25305c', '#1b2448', '#d8c08a', '#e8c062', '#c99a2e'), f('Forest', '#2c5a45', '#214736', '#efe2c0', '#e6bd5c', '#7a1420'), f('Lilac', '#cdbcf2', '#b6a1e6', '#3d2470', '#f1d08a', '#5a2bb0'), f('Gilded', '#e8b84e', '#cf9a30', '#1a1420', '#fff0c2', '#141017')],
  //            name          wood       sky        horizon    ring       pines
  globe: [f('Walnut', '#5a2c18', '#0d1c44', '#6d8fd0', '#e8b455', '#1f5a40'), f('Cherry', '#7d1022', '#24104a', '#d987a8', '#f0c069', '#22593f'), f('Ink', '#14161d', '#04121f', '#3fa58c', '#d9dde6', '#1d5148'), f('Porcelain', '#eef1f5', '#2b6cb8', '#c9e6ff', '#e6b04c', '#2c6d4f'), f('Violet', '#3d1f78', '#170a35', '#b06be0', '#f2cc74', '#2a4d63'), f('Gilded', '#d9a233', '#0b0b14', '#7a5a2a', '#fff3cf', '#2f4a2c')],
  //            name          enamel     -          gems       gold       light
  heart: [f('Ruby', '#b00922', '#6c0012', '#ff4d6b', '#edb44e', '#ff4060'), f('Blush', '#f07fa3', '#b93a66', '#ffffff', '#f2bd6b', '#ffb3cc'), f('Sapphire', '#0d2f9c', '#06184f', '#7fc0ff', '#e9c063', '#4f8cff'), f('Emerald', '#04633f', '#02351f', '#9dffd0', '#edc062', '#28d98d'), f('Obsidian', '#0e0f14', '#000000', '#ff3b5c', '#d8dbe4', '#7b86ff'), f('Pearl', '#f3ece6', '#cbbfb6', '#ff9ec0', '#f0b64a', '#ffe6f0')],
  //            name          body       chest      wings      gold       eyes' key
  owl: [f('Dusk', '#4a3f8f', '#e9e2ff', '#342c70', '#f2b944', '#a99bff'), f('Barn', '#a8642f', '#fff0d8', '#7c431c', '#f0b03e', '#ffc98a'), f('Snow', '#eef3fa', '#ffffff', '#c7d5e8', '#f0b84a', '#cfe4ff'), f('Moss', '#3f6b45', '#eef2d2', '#2b4d31', '#efbd4c', '#a9e88f'), f('Rose', '#d8708f', '#ffeaf0', '#b04b6e', '#f4c06a', '#ffc0d4'), f('Onyx', '#15161c', '#d9ad4e', '#0c0d11', '#f5c65a', '#ffcf6a')],
  //            name          first      second     marble     gold       stone
  crossing: [f('Classic', '#f7f5f0', '#1a1d26', '#20242e', '#efb543', '#5b7dff'), f('Coral', '#fff3ee', '#e2543f', '#6d2a22', '#f2be60', '#ffb199'), f('Lagoon', '#eefaf8', '#0c6b72', '#0b3b40', '#efc15c', '#66f0dd'), f('Amethyst', '#f6f0ff', '#5b27a8', '#2b1450', '#f1c468', '#c795ff'), f('Night', '#23262f', '#0b0c10', '#101218', '#dfe3ec', '#8fb0ff'), f('Solid gold', '#f0bc4a', '#c98d1f', '#15110a', '#fff0bf', '#ff3f55')],
};
export type GiftKind = keyof typeof FINISHES;
