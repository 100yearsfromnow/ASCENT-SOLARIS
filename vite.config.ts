import { defineConfig } from 'vite';

export default defineConfig({
  base: '/ASCENT-SOLARIS/', // must match the repo name's case exactly,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000, // three.js alone is ~500 kB
  },
});
