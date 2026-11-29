/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        petcare: {
          primary: '#164A41',
          secondary: '#2D7A6E',
          heading: '#18382E',
          canvas: '#F7F7F2',
          card: '#FFFFFF',
          sage: '#E6EFEA',
          border: '#E2E1D9',
        },
        triage: {
          emergency: {
            bg: '#FEE2E2',
            text: '#B91C1C',
          },
          urgent: {
            bg: '#FEF3C7',
            text: '#B45309',
          },
          routine: {
            bg: '#DCFCE7',
            text: '#15803D',
          },
        },
      },
    },
  },
  plugins: [],
}

