import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/instr/',
  server: {
    port: 5173,
    strictPort: false, // если занят, Vite возьмёт следующий порт и напечатает его
    host: true,
    open: true, // автоматически открывать правильный адрес в браузере
  },
});


