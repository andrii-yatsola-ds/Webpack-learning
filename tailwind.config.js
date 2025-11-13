/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './dev/**/*.{js,scss}',
    './sections/**/*.liquid',
    './snippets/**/*.liquid',
    './templates/**/*.liquid',
    './layout/**/*.liquid',
    './blocks/**/*.liquid',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
