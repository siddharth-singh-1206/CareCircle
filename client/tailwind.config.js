/** @type {import('tailwindcss').Config} */
//
// CareCircle design tokens.
// - One typeface (Atkinson Hyperlegible Next): built for low-vision readers,
//   which suits caregivers reading medicine names and doses.
// - No text below 12px. Body copy is 15-16px.
// - Teal is the brand; red is reserved for allergies and emergencies,
//   amber for refills and warnings, green for doses taken.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next"', '"Atkinson Hyperlegible"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.125rem' }], // 13px: meta, captions
        sm: ['0.9375rem', { lineHeight: '1.375rem' }], // 15px: dense body, controls
        base: ['1rem', { lineHeight: '1.5rem' }], // 16px: body
        lg: ['1.125rem', { lineHeight: '1.625rem' }], // 18px: card titles
        xl: ['1.3125rem', { lineHeight: '1.75rem' }], // 21px: section titles
        '2xl': ['1.625rem', { lineHeight: '2rem', letterSpacing: '-0.01em' }], // 26px: page titles
        '3xl': ['2rem', { lineHeight: '2.375rem', letterSpacing: '-0.015em' }], // 32px
      },
      colors: {
        brand: {
          50: '#EEF7F6',
          100: '#D6EDEA',
          200: '#ABD9D3',
          300: '#7DC2BA',
          500: '#13968C', // decorative only (fills, icons on dark)
          600: '#0B7570', // text and links on white (AA)
          700: '#0A5F5B',
          800: '#0B4A4D', // hover on primary
          900: '#0D3A3F', // primary buttons, sidebar
        },
        canvas: '#F2F5F4', // app background
        line: '#DCE4E2', // borders and dividers
      },
      borderRadius: {
        xl: '0.75rem', // 12px controls
        '2xl': '1rem', // 16px panels
      },
      boxShadow: {
        pop: '0 12px 32px -8px rgba(13, 58, 63, 0.22), 0 2px 6px rgba(13, 58, 63, 0.08)', // menus, modals
      },
    },
  },
  plugins: [],
};
