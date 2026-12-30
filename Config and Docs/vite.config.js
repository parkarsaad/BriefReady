import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: 'BriefReady',
  build: {
    outDir: 'dist/client',
    emptyOutDir: true
  },
  plugins: [cloudflare()]
});
