import type { Sprite, SpritePack } from './types';
import { pixelIconMarkup } from '../icons/geometry';
export const sprites: Record<string, Sprite> = Object.fromEntries(
 ['heart'].map(name=>[name,{
 id:name,svg:pixelIconMarkup(`sprite-${name}`).replace('fill="currentColor"','fill="{color}"')
 }])
);
/** The only sprite in use: the logo's heart, in Signal Red. */
export const alphaPacks: Record<string, SpritePack> = {
  signature: { sprites: [sprites.heart], colors: ['#f24646'] },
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
