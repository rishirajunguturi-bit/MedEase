/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        forest: {
          DEFAULT: '#244B32',
          hover: '#193923',
          container: '#E8F1E9',
          ink: '#083918',
        },
        sage: {
          DEFAULT: '#3D774B',
          hover: '#285934',
          container: '#F3F8F3',
          ink: '#15381E',
        },
        mint: {
          accent: '#77BA84',
          tint: '#DCEBD9',
        },
        linen: '#FAF7F0',
        surface: '#FFFFFF',
        subtle: '#F2EFE6',
        ink: {
          DEFAULT: '#262925',
          secondary: '#444843',
          subtle: '#5C5F5A',
        },
        sand: {
          border: '#E0DDD2',
          outline: '#9E9B90',
        },
        info: {
          DEFAULT: '#2C5E8A',
          container: '#EAF2FA',
          border: '#C9DDF0',
          ink: '#0D2D4A',
        },
        plum: {
          DEFAULT: '#6D4C7D',
          container: '#F5EFF8',
          border: '#E2D4EA',
          ink: '#381E45',
        },
        terracotta: {
          DEFAULT: '#B36A46',
          container: '#FFEDE6',
          border: '#FFDBCC',
          ink: '#713616',
          dark: '#552003',
        },
        indigoBrand: {
          DEFAULT: '#4B558A',
          container: '#EEF0FA',
          border: '#D5DAF0',
          ink: '#1E254D',
        },
        verified: {
          DEFAULT: '#286B3C',
          container: '#E4F2E7',
          border: '#B7DFC1',
          ink: '#083918',
        },
        caution: {
          DEFAULT: '#D97706',
          container: '#FEF3C7',
          ink: '#472A00',
        },
        danger: {
          DEFAULT: '#B91C1C',
          container: '#FEE2E2',
          ink: '#690005',
        },
      },
    },
  },
  plugins: [],
};
