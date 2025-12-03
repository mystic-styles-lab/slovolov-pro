/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        dark: {
          bg: '#1a1a1a',
          surface: '#242424',
          border: '#333333',
          hover: '#2a2a2a',
          selected: '#1a3a5c',
          text: '#e0e0e0',
          muted: '#888888',
        }
      }
    },
  },
  plugins: [],
}
