import type { Sprite, SpritePack } from './types';
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const sprites: Record<string, Sprite> = {
  heart: { id: 'heart', svg: svg('<path fill="{color}" stroke="none" d="M8 13h16v8h16v-8h16v24h-8v8h-8v8h-8v8h-8v-8h-8v-8H8V29H0V13z" transform="translate(5 0) scale(.85)"/>') },
  arrow: { id: 'arrow', svg: svg('<path d="M10 48 49 12M22 12h27v27"/><path opacity=".35" d="M10 37 35 12"/>') },
  star: { id: 'star', svg: svg('<path fill="{color}" stroke="none" d="m32 3 7 21 22 8-22 7-7 22-8-22L3 32l21-8z"/>') },
  orbit: { id: 'orbit', svg: svg('<circle cx="32" cy="32" r="17"/><ellipse cx="32" cy="32" rx="29" ry="9" transform="rotate(-35 32 32)"/><circle cx="52" cy="17" r="4" fill="{color}" stroke="none"/>') },
  cube: { id: 'cube', svg: svg('<path d="m32 5 24 14v27L32 60 8 46V19zM8 19l24 14 24-14M32 33v27"/>') },
  bracket: { id: 'bracket', svg: svg('<path d="m22 14-18 18 18 18M42 14l18 18-18 18M37 9 27 55"/>') },
  grid: { id: 'grid', svg: svg('<path fill="{color}" stroke="none" d="M8 8h12v12H8zm18 0h12v12H26zm18 18h12v12H44zM26 26h12v12H26zM8 44h12v12H8zm36 0h12v12H44z"/>') },
};
export const alphaPacks: Record<string, SpritePack> = {
  digital: { sprites: [sprites.grid, sprites.star, sprites.arrow, sprites.cube], colors: ['#4776ff', '#9b5cff', '#35e0e8', '#f24646'] },
  engineering: { sprites: [sprites.cube, sprites.bracket, sprites.orbit, sprites.grid], colors: ['#4776ff', '#35e0e8', '#9b5cff'] },
  identity: { sprites: [sprites.heart, sprites.star, sprites.orbit], colors: ['#f24646', '#9b5cff', '#4776ff'] },
};
export function spriteUrl(sprite: Sprite, color: string): string {
  return sprite.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sprite.svg.replaceAll('{color}', color))}` : sprite.src ?? '';
}
export interface LoadedSprite { id?: string; image: HTMLImageElement; frame?: Sprite['frame'] }
/** Decode once, outside the animation loop. Failed custom assets are skipped. */
export async function loadPacks(packs: Record<string, SpritePack>): Promise<Map<string, LoadedSprite[]>> {
  const cache = new Map<string, Promise<HTMLImageElement | null>>();
  const result = new Map<string, LoadedSprite[]>();
  await Promise.all(Object.entries(packs).map(async ([name, pack]) => {
    const loaded = await Promise.all(pack.sprites.flatMap(sprite => (sprite.svg ? pack.colors : ['']).map(async color => {
      const url = spriteUrl(sprite, color);
      if (!url) return null;
      if (!cache.has(url)) cache.set(url, new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
      }));
      const image = await cache.get(url)!;
      return image ? { id: sprite.id, image, frame: sprite.frame } : null;
    })));
    result.set(name, loaded.filter(sprite => sprite !== null));
  }));
  return result;
}
