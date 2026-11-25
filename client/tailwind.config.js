/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#0E4B1D',
          dark: '#093414',
          light: '#16682A',
        },
        sprout: {
          DEFAULT: '#76B800',
          dark: '#5E9300',
          light: '#EBF5D6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
