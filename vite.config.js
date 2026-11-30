import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base: './' → derlenen dosyalar göreli yollarla yüklenir; böylece
// GitHub Pages alt dizini (kullanici.github.io/repo-adi/), Vercel ve Netlify'da
// hiçbir ayar değiştirmeden çalışır.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // GitHub Pages "Deploy from a branch" → main / docs klasöründen yayınlanır.
  build: { outDir: 'docs', emptyOutDir: true },
});
