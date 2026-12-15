import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export interface BuildChangeEntry {
  title: string;
  updatedAt: string;
}

function mapFileToRussianChange(relPath: string): string {
  const p = relPath.replace(/\\/g, '/');
  if (p.includes('CargoScanner')) return 'Сканер камеры, штрих-кодов и фото накладных';
  if (p.includes('universalBarcodeDetector') || p.includes('barcodeCountryDetector')) return 'Распознавание треков Китая и СНГ для iPhone и Android';
  if (p.includes('labelOcrService')) return 'AI-определение получателя, телефона и карго-кода';
  if (p.includes('ClientsView')) return 'Вкладка клиентов и массовая отправка в WhatsApp';
  if (p.includes('QuickIssueView')) return 'Быстрая выдача по последним цифрам трека или телефона';
  if (p.includes('TariffSettingsModal')) return 'Калькулятор тарифа $/кг и курс KZT/RUB/USD';
  if (p.includes('CloudSyncModal') || p.includes('cloudSyncService') || p.includes('firebase')) return 'Облачная синхронизация склада между устройствами';
  if (p.includes('InventoryTable')) return 'Складской реестр, оплаты и статусы посылок';
  if (p.includes('excelService') || p.includes('ExcelExportModal')) return 'Экспорт в Excel (.xlsx), CSV (UTF-8 BOM) и WhatsApp';
  if (p.includes('QrGenerator')) return 'Печать штрих-кодов и QR-этикеток';
  if (p.includes('MovementModal') || p.includes('MovementHistoryView') || p.includes('AddNewItemModal')) return 'Учёт прихода, расхода и история движения';
  if (p.includes('PWAInstall') || p.includes('usePWAInstall')) return 'Установка на экран iPhone и Android';
  if (p.includes('AppUpdate') || p.includes('appUpdateService') || p.includes('useAppUpdate')) return 'Кнопка и центр обновлений приложения';
  if (p.includes('WarehouseHeader') || p.includes('App.tsx') || p.includes('index.css') || p.includes('index.html')) return 'Интерфейс и мобильная навигация';
  if (p.includes('inventoryStorage')) return 'База, расчёт тарифа и звуковой сигнал';
  return 'Обновление компонентов приложения';
}

function collectRecentChanges(rootDir: string): BuildChangeEntry[] {
  const targets = [path.join(rootDir, 'src'), path.join(rootDir, 'index.html')];
  const rawFiles: Array<{ rel: string; mtimeMs: number }> = [];

  const walk = (target: string) => {
    if (!fs.existsSync(target)) return;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
        walk(path.join(target, entry.name));
      }
    } else {
      rawFiles.push({ rel: path.relative(rootDir, target), mtimeMs: stat.mtimeMs });
    }
  };

  targets.forEach(walk);
  rawFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const seen = new Set<string>();
  const result: BuildChangeEntry[] = [];
  for (const item of rawFiles) {
    const title = mapFileToRussianChange(item.rel);
    if (!seen.has(title)) {
      seen.add(title);
      result.push({
        title,
        updatedAt: new Date(item.mtimeMs).toISOString(),
      });
    }
    if (result.length >= 5) break;
  }
  return result;
}

export default defineConfig(() => {
  const appBuildId = Date.now().toString(36);
  const appBuiltAt = new Date().toISOString();
  const appBuildChanges = collectRecentChanges(__dirname);
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base: basePath,
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
      __APP_BUILT_AT__: JSON.stringify(appBuiltAt),
      __APP_BUILD_CHANGES__: JSON.stringify(appBuildChanges),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['apple-touch-icon.png', 'icon.svg'],
        manifest: {
          id: basePath,
          name: 'КаргоСклад — Сканер посылок и Excel',
          short_name: 'КаргоСклад',
          description: 'Сканер штрих-кодов и накладных из Китая, учёт посылок и отправка Excel в WhatsApp на iPhone и Android.',
          theme_color: '#020617',
          background_color: '#020617',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: basePath,
          scope: basePath,
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*|.*\.traineddata\.gz$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ocr-traineddata-cache',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'write-app-version',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'app-version.json'),
              JSON.stringify(
                { buildId: appBuildId, builtAt: appBuiltAt, changes: appBuildChanges },
                null,
                2
              ),
              'utf8'
            );
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
