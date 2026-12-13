import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    root: __dirname,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        {
          find: '@famo/ui/styles',
          replacement: path.resolve(__dirname, '../../packages/ui/src/styles/index.css'),
        },
        {
          find: '@famo/ui',
          replacement: path.resolve(__dirname, '../../packages/ui/src/index.ts'),
        },
        {
          find: '@famo/api-client',
          replacement: path.resolve(__dirname, '../../packages/api-client/src/index.ts'),
        },
        {
          find: '@',
          replacement: path.resolve(__dirname, '.'),
        },
      ],
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
    },
    preview: {
      allowedHosts: true as const,
    },
  };
});
