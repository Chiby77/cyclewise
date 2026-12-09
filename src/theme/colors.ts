/**
 * CycleWise design tokens. Mirrors `tailwind.config.js` — keep both in sync.
 *
 * Meaning is consistent everywhere:
 *   rose   = period (logged = solid, predicted = soft/dashed)
 *   teal   = fertile window
 *   violet = ovulation
 *   amber  = attention (late period, safety notes)
 */
export const palette = {
  rose: '#E8467C',
  roseDark: '#C9305F',
  roseSoft: '#FDEFF3',
  roseMid: '#F9C9D7',
  teal: '#12A594',
  tealSoft: '#E3F6F3',
  violet: '#7C5CFA',
  violetSoft: '#EFEBFF',
  amber: '#C26A06',
  amberSoft: '#FFF4E0',
  blue: '#3B82F6',
  blueSoft: '#E8F1FE',
  green: '#16A34A',
  red: '#DC2626',

  canvas: '#FAF6F7',
  surface: '#FFFFFF',
  surface2: '#F5EFF1',
  line: '#EFE5E9',
  ink: '#1F1A1E',
  muted: '#8B7F87',

  dCanvas: '#141013',
  dSurface: '#1E191D',
  dSurface2: '#2A2328',
  dLine: '#352C32',
  dInk: '#F5EFF2',
  dMuted: '#A89BA4',
  dRose: '#F0628F',
  dRoseSoft: '#3A1E2A',
  dTealSoft: '#173330',
  dVioletSoft: '#2A2342',
  dAmberSoft: '#3A2A12',
};

export type ThemeColors = ReturnType<typeof getThemeColors>;

export function getThemeColors(isDark: boolean) {
  return {
    isDark,
    canvas: isDark ? palette.dCanvas : palette.canvas,
    surface: isDark ? palette.dSurface : palette.surface,
    surface2: isDark ? palette.dSurface2 : palette.surface2,
    line: isDark ? palette.dLine : palette.line,
    ink: isDark ? palette.dInk : palette.ink,
    muted: isDark ? palette.dMuted : palette.muted,
    rose: isDark ? palette.dRose : palette.rose,
    roseSoft: isDark ? palette.dRoseSoft : palette.roseSoft,
    teal: palette.teal,
    tealSoft: isDark ? palette.dTealSoft : palette.tealSoft,
    violet: palette.violet,
    violetSoft: isDark ? palette.dVioletSoft : palette.violetSoft,
    amber: isDark ? '#F5A524' : palette.amber,
    amberSoft: isDark ? palette.dAmberSoft : palette.amberSoft,
    blue: palette.blue,
    onPrimary: '#FFFFFF',
    heroGradient: (isDark ? ['#3A1630', '#1E191D'] : ['#FFE3EC', '#FAF6F7']) as readonly [string, string],
  };
}
