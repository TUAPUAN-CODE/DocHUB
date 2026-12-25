/** land.json, written with the pictures by scripts/layout3d/land.py. Things: [x, y, w, d, turn, height, colour], trees: [x, y, width] */
/** the maps, the largest first; each lies inside the one before */
export const MAPS = ['c', 'l', 'm', 'k', 'b', 'n', 'a'] as const;
export type MapKey = (typeof MAPS)[number];
export interface Land extends Record<MapKey, number[]> { road: number[][]; tree: number[][]; house: number[][]; hall: number[][] }
export interface LandFiles extends Record<MapKey, ImageBitmap | HTMLImageElement> { info: Land }
