/** @type {import('tailwindcss').Config} */
// Keep in sync with src/theme/colors.ts
module.exports = {
  darkMode: 'class',
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        rose: { DEFAULT: '#E8467C', dark: '#C9305F', soft: '#FDEFF3', mid: '#F9C9D7', night: '#F0628F', 'night-soft': '#3A1E2A' },
        teal: { DEFAULT: '#12A594', soft: '#E3F6F3', 'night-soft': '#173330' },
        violet: { DEFAULT: '#7C5CFA', soft: '#EFEBFF', 'night-soft': '#2A2342' },
        amber: { DEFAULT: '#C26A06', soft: '#FFF4E0', night: '#F5A524', 'night-soft': '#3A2A12' },
        canvas: { DEFAULT: '#FAF6F7', night: '#141013' },
        surface: { DEFAULT: '#FFFFFF', 2: '#F5EFF1', night: '#1E191D', 'night-2': '#2A2328' },
        line: { DEFAULT: '#EFE5E9', night: '#352C32' },
        ink: { DEFAULT: '#1F1A1E', night: '#F5EFF2' },
        muted: { DEFAULT: '#8B7F87', night: '#A89BA4' },
      },
      borderRadius: {
        '4xl': '28px',
      },
    },
  },
  plugins: [],
};
