/** Committed configuration is the production authority. Browser drafts are not source edits. */
export type MotionPreset = 'none' | 'rotate' | 'pulse' | 'float' | 'scale' | 'hover';
export interface IconSettings {
  size?: number; color?: string; stroke?: number; opacity?: number;
  animation?: { enabled: boolean; preset: MotionPreset; duration: number; delay: number;
    easing: 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out'; loop: boolean; trigger: 'hover' | 'continuous' };
}
export interface IconConfiguration { version: 1; defaults: IconSettings; icons: Record<string, IconSettings>; instances: Record<string, IconSettings> }
export const iconConfiguration: IconConfiguration = { version: 1, defaults: {}, icons: {}, instances: {} };
export function resolveIconSettings(id: string, instance?: string): IconSettings {
  return { ...iconConfiguration.defaults, ...iconConfiguration.icons[id], ...(instance ? iconConfiguration.instances[instance] : {}) };
}
