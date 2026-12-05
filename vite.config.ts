import { configDefaults, defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveReleaseVersion } from './scripts/releaseVersion';

export default defineConfig(({ mode }) => {
  // Shell and .env-file overrides win; the latest release tag is the fallback.
  const viteEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const appVersion = viteEnv.VITE_APP_VERSION || resolveReleaseVersion();
  // Netlify sets CONTEXT (production, deploy-preview, branch-deploy); Sentry uses it as the environment.
  const deployContext = viteEnv.VITE_DEPLOY_CONTEXT || process.env.CONTEXT;

  return {
    define: {
      ...(appVersion ? { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion) } : {}),
      ...(deployContext ? { 'import.meta.env.VITE_DEPLOY_CONTEXT': JSON.stringify(deployContext) } : {}),
    },
    plugins: [
      react()
    ],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: true,
      exclude: [...configDefaults.exclude, '.claude/**'],
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
      chunkSizeWarningLimit: 1000,
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        '@mui/material',
        '@emotion/react',
        '@emotion/styled'
      ],
      exclude: ['lucide-react']
    }
  };
});
