import { defineConfig } from 'vite';

export default defineConfig({
  base: '/ascent-solaris/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000, // three.js alone is ~500 kB
  },
});
