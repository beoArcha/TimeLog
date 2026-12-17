/// <reference types="vitest" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import tsconfigPaths from 'vite-tsconfig-paths';
import { resolveDevServerConfig } from './config/devServer.ts';
import { readLimits } from './tests/shared/limits.ts';

export default defineConfig(() => {
  const devConfig = resolveDevServerConfig();
  const base = process.env.VITE_BASE_URL || '/';
  const limits = readLimits();
  const coverageThresholds = (scope: string) => ({
    lines: limits.require(`${scope}.lines`),
    functions: limits.require(`${scope}.functions`),
    branches: limits.require(`${scope}.branches`),
    statements: limits.require(`${scope}.statements`),
  });

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      tsconfigPaths(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'icons/*.png'],
        manifest: {
          name: 'TimeLog by oXyFlow',
          short_name: 'TimeLog',
          description: 'Lightweight, local-first work timer and task tracker',
          theme_color: '#090d16',
          background_color: '#090d16',
          display: 'standalone',
          orientation: 'any',
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
      }),
    ],

    server: {
      host: devConfig.host,
      port: devConfig.port,
      strictPort: true,
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {
        ignored: ['**/src-tauri/**']
      },
    },
    test: {
      testTimeout: limits.require('test.vitest.timeout') * 1000,
      // Node 25+ ships an experimental global localStorage that is undefined without
      // --localstorage-file and shadows jsdom's implementation, so workers disable it.
      // Older Node versions reject unknown flags, hence the feature check.
      execArgv: process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')
        ? ['--no-experimental-webstorage']
        : [],
      environment: 'jsdom',
      environmentMatchGlobs: [
        ['scripts/**', 'node'],
        ['tests/architecture/**', 'node'],
        ['tests/unit/workflows/rules/**', 'node'],
        ['tests/unit/features/reports/reportCalculator*', 'node'],
      ],
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        'tests/e2e/**',
        'tests/desktop/**',
        '**/.{idea,git,cache,output,temp}/**',
        '**/{karma,rollup,webpack,vite,vitest}.config.*',
        '**/.stryker-tmp/**',
        '**/.stryker-sandbox/**',
        'reports/**'
      ],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json', 'json-summary', 'html'],
        exclude: [
          'node_modules/**',
          'dist/**',
          '.git/**',
          '.vscode/**',
          'src/bindings/**',
          'src-tauri/**',
          'src/App.tsx',
          'src/components/ui/**',
          'src/common/i18n/dictionaries'
        ],
        thresholds: {
          global: coverageThresholds('coverage.global'),
          './src/features/**': coverageThresholds('coverage.features'),
          './src/plugins/**': coverageThresholds('coverage.plugins'),
          './src/common/**': coverageThresholds('coverage.common'),
          './src/layouts/**': coverageThresholds('coverage.layouts'),
          './src/components/**': coverageThresholds('coverage.components'),
        },
      },
    },
  };
});
