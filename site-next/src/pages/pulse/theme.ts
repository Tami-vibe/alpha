/** Pulse owns its preference; an unsaved OS theme must not replace the light design. */
export function resolvePulseTheme(saved: string | null): 'light' | 'dark' {
  return saved === 'dark' ? 'dark' : 'light';
}
