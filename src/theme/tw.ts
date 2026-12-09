/**
 * Shared NativeWind class strings so every screen pairs light and dark
 * variants the same way. Full literal strings live here so Tailwind can see them.
 */
export const tw = {
  canvas: 'bg-canvas dark:bg-canvas-night',
  surface: 'bg-surface dark:bg-surface-night',
  surface2: 'bg-surface-2 dark:bg-surface-night-2',
  border: 'border-line dark:border-line-night',
  ink: 'text-ink dark:text-ink-night',
  muted: 'text-muted dark:text-muted-night',
  rose: 'text-rose dark:text-rose-night',
  roseBg: 'bg-rose dark:bg-rose-night',
  roseSoftBg: 'bg-rose-soft dark:bg-rose-night-soft',
  tealSoftBg: 'bg-teal-soft dark:bg-teal-night-soft',
  violetSoftBg: 'bg-violet-soft dark:bg-violet-night-soft',
  amberSoftBg: 'bg-amber-soft dark:bg-amber-night-soft',
  amber: 'text-amber dark:text-amber-night',
  card: 'bg-surface dark:bg-surface-night rounded-3xl border border-line dark:border-line-night',
  input:
    'bg-surface-2 dark:bg-surface-night-2 rounded-2xl px-4 py-3.5 text-base text-ink dark:text-ink-night border border-line dark:border-line-night',
};
