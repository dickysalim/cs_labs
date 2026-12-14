import { defineConfig } from 'vite';

// `npm run build` writes skills/cs-labs/app/dist (the browser app, served by server.cjs) and app/desktop.html
// (the desktop app's page, one file). `npm run dev` works on the interface against a running server on 4005.
const lab = { target: 'http://127.0.0.1:4005', changeOrigin: true };

export default defineConfig(({ mode }) => ({
  base: mode === 'static' ? './' : '/',
  build: {
    outDir: mode === 'static' ? '.single' : '../skills/cs-labs/app/dist',
    assetsDir: '_hub',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    proxy: { '/api': lab, '/ref': lab, '/ref-thumb': lab, '/p': lab, '/thumbs': lab, '/_lab': lab },
  },
}));
