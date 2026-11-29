const path = require('node:path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{js,jsx}'),
  ],
  theme: { extend: { colors: { brand: '#4F46E5', violet: '#7C3AED', ink: '#1E293B', success: '#16A34A', danger: '#DC2626' } } },
  plugins: [],
};
