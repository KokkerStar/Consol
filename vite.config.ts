import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    // Domyślnie Vitest podaje pusty tekst zamiast treści plików CSS.
    css: { include: /\.css\?raw$/ },
  },
});
