/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' makes the build work on any static host (GitHub Pages sub-path, Netlify, ...).
export default defineConfig({
  plugins: [react()],
  base: './',
  test: { environment: 'jsdom', globals: true },
});
