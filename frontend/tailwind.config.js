/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#0A0F1E',
          panel: '#0F172A',
          border: '#1F2937',
          accent: '#C9A84C',
        },
      },
    },
  },
  plugins: [],
}
