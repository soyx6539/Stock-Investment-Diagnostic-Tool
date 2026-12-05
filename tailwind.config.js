/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Pretendard Variable"',
          'Pretendard',
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          '"Noto Sans KR"',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
      colors: {
        /* Material 3 Expressive cobalt palette (white + blue) */
        brand: {
          50: '#EFF4FF',
          100: '#DBE6FF',
          200: '#BFD3FF',
          300: '#93B4FF',
          400: '#5E8DFF',
          500: '#3B6EF6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
        canvas: '#F5F7FA',
      },
      borderRadius: {
        squircle: '1.375rem',
        'squircle-lg': '1.75rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 24px -18px rgba(15, 23, 42, 0.35)',
        'card-hover': '0 2px 4px rgba(15, 23, 42, 0.05), 0 18px 34px -18px rgba(37, 99, 235, 0.35)',
        sheet: '0 -18px 48px -24px rgba(15, 23, 42, 0.45)',
        fab: '0 12px 28px -10px rgba(37, 99, 235, 0.65)',
      },
      transitionTimingFunction: {
        /* M3E spring: overshoots a touch on the way in */
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        emphasized: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'sheet-up': {
          '0%': { opacity: '0', transform: 'translateY(28px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.9)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'wave-rise': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.3s cubic-bezier(0.2, 0, 0, 1) both',
        'sheet-up': 'sheet-up 0.38s cubic-bezier(0.34, 1.3, 0.64, 1) both',
        'fade-in': 'fade-in 0.22s ease-out both',
        'pop-in': 'pop-in 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'wave-rise': 'wave-rise 0.55s cubic-bezier(0.2, 0, 0, 1) both',
      },
    },
  },
  plugins: [],
};
