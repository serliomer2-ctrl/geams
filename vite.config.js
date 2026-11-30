import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { copyFileSync, createReadStream, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Sanal arka plan için MediaPipe WASM dosyalarını siteyle birlikte yayınla
// (harici CDN'e bağımlılık olmasın). Çıktı: docs/mediapipe/*
function mediapipeAssets() {
  const dir = resolve('node_modules/@mediapipe/tasks-vision/wasm');
  const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
  return {
    name: 'mediapipe-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url && req.url.match(/\/mediapipe\/(vision_wasm_internal\.(js|wasm))/);
        if (!m) return next();
        res.setHeader('Content-Type', m[2] === 'js' ? 'text/javascript' : 'application/wasm');
        createReadStream(join(dir, m[1])).pipe(res);
      });
    },
    writeBundle(opts) {
      const out = join(opts.dir, 'mediapipe');
      mkdirSync(out, { recursive: true });
      files.forEach((f) => copyFileSync(join(dir, f), join(out, f)));
    },
  };
}

// base: './' → göreli yollar; GitHub Pages alt dizini, özel alan adı,
// Vercel ve Netlify'da ayar değiştirmeden çalışır.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), mediapipeAssets()],
  // GitHub Pages "Deploy from a branch" → main / docs klasöründen yayınlanır.
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
