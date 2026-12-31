import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { transformSync } from 'esbuild';
import { transformCssForChrome74 } from './scripts/chrome74CssCompat.ts';

const require = createRequire(import.meta.url);

export default defineConfig(({ command }) => {
  return {
    // Expose NEXT_PUBLIC_* to the browser as well as the Vite-native VITE_* prefix.
    // Both NEXT_PUBLIC_APP_URL and VITE_APP_URL can configure the Cashfree return domain.
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    plugins: [
      react(), 
      tailwindcss(),
      {
        name: 'chrome74-css-compat',
        enforce: 'post' as const,
        generateBundle(_options: unknown, bundle: Record<string, { type: string; fileName?: string; source?: string | Uint8Array }>) {
          for (const asset of Object.values(bundle)) {
            if (asset.type === 'asset' && asset.fileName?.endsWith('.css') && typeof asset.source === 'string') {
              asset.source = transformCssForChrome74(asset.source);
            }
          }
        },
      },
      {
        name: 'prune-legacy-katex-and-android-assets',
        enforce: 'post' as const,
        generateBundle(_options: unknown, bundle: Record<string, { type: string; fileName?: string; source?: string | Uint8Array }>) {
          // Chrome 74+ supports .woff2 natively; drop duplicate KaTeX .ttf/.woff fonts (~817 KB savings).
          for (const [key, asset] of Object.entries(bundle)) {
            if (asset.type === 'asset' && /^assets\/KaTeX_.*\.(?:ttf|woff)$/i.test(asset.fileName || '')) {
              delete bundle[key];
            } else if (asset.type === 'asset' && asset.fileName?.endsWith('.css') && typeof asset.source === 'string') {
              if (asset.source.includes('KaTeX_')) {
                asset.source = asset.source
                  .replace(/,?\s*url\([^)]*KaTeX_[^)]*\.(?:woff|ttf)\)\s*format\(["'](?:woff|truetype)["']\)/gi, '');
              }
            }
          }
        },
        closeBundle() {
          if (process.env.VITE_APP_TARGET !== 'android') return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          for (const entry of fs.readdirSync(distDir)) {
            if (/^apple-touch-startup-.*\.png$/i.test(entry) || /^og-preview\./i.test(entry) || entry === 'og') {
              fs.rmSync(path.join(distDir, entry), { recursive: true, force: true });
            }
          }
        },
      },
      {
        name: 'non-blocking-css',
        enforce: 'post' as const,
        transformIndexHtml(html: string) {
          // Strip dev-only Vite HMR WebSocket patch in production builds so Capacitor (https://localhost) never runs it (F10).
          const prodHtml =
            command === 'build'
              ? html.replace(/\s*<script[^>]*src=["']\/boot\/bootstrap-guard\.js["'][^>]*><\/script>/gi, '')
              : html;
          // CSP script-src forbids inline event handlers (onload="..."), so do
          // not rewrite stylesheet links into inline-handler preload hacks.
          // Minify any remaining inline JS only if present (data JSON-LD is skipped).
          return prodHtml.replace(
            /<script(?![^>]*\b(?:src|type="application\/ld\+json")=)([^>]*)>([\s\S]*?)<\/script>/gi,
            (_match, attrs, code) => {
              const trimmed = code.trim();
              if (!trimmed) return `<script${attrs}></script>`;
              try {
                const result = transformSync(trimmed, { minify: true, loader: 'js' });
                return `<script${attrs}>${result.code.trim()}</script>`;
              } catch {
                return `<script${attrs}>${code}</script>`;
              }
            }
          );
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
          'brand-logo.avif',
          'brand-logo.webp',
          'icon.svg'
        ],
        manifest: {
          id: '/',
          name: 'Disha PYQ — Previous Year Questions & Exam Prep',
          short_name: 'Disha PYQ',
          description: 'Disha PYQ — Premier competitive-exam preparation platform for Previous Year Questions, Mock Tests, and Performance Analytics.',
          theme_color: '#7045D8',
          background_color: '#130E26',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          share_target: {
            action: '/?shared=1',
            method: 'GET',
            params: {
              title: 'title',
              text: 'text',
              url: 'url',
            },
          },
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
            {
              src: '/apple-touch-icon.png',
              sizes: '180x180',
              type: 'image/png',
              purpose: 'any',
            },
          ],
          // P1: richer install dialog (Android). Narrow = real first screen
          // (unified splash), wide = existing OG preview artwork.
          screenshots: [
            {
              src: '/splash-screenshot-narrow.png',
              sizes: '750x1334',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'DishaPYQ — आपका स्टडी स्पेस',
            },
            {
              src: '/og-preview.jpg',
              sizes: '1200x630',
              type: 'image/jpeg',
              form_factor: 'wide',
              label: 'DishaPYQ — राजस्थान प्रतियोगी परीक्षा PYQ प्रश्न बैंक',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-push-handler.js'],
          mode: command === 'build' ? 'production' : 'development',
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // iOS launch images are fetched on demand by the matching device only;
          // Admin, PDF/export, AI importer, and RichText/Markdown chunks cache on
          // demand via runtimeCache so initial SW install stays lean (~3 MB vs 9.2 MB).
          globIgnores: [
            '**/apple-touch-startup-*.png',
            '**/og-preview.png',
            '**/assets/Admin*.js',
            '**/assets/MonetizationHub-*.js',
            '**/assets/PlanManagementDashboard-*.js',
            '**/assets/StudentCrmHub-*.js',
            '**/assets/StaffManagementSection-*.js',
            '**/assets/BackupRestoreSection-*.js',
            '**/assets/AIApiManagementSection-*.js',
            '**/assets/AIImportModal-*.js',
            '**/assets/AddQuestionsModal-*.js',
            '**/assets/HTMLImportMCQModal-*.js',
            '**/assets/ExcelCsvQuestionImporter-*.js',
            '**/assets/BulkQuestionDeleteModal-*.js',
            '**/assets/DuplicateQuestionsHubModal-*.js',
            '**/assets/QuestionHealthAuditor-*.js',
            '**/assets/QuestionReportDesk-*.js',
            '**/assets/PDFExportModal-*.js',
            '**/assets/jspdf*.js',
            '**/assets/html2canvas*.js',
            '**/assets/smartArticleImporter-*.js',
            '**/assets/aiProviderService-*.js',
            '**/assets/RichText-*.js',
            '**/assets/KaTeXMath-*.js',
            '**/assets/KaTeXMath-*.css',
            '**/assets/katex-*.js',
            '**/assets/GfmMarkdown-*.js',
          ],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          // Only skip Workbox revisions on content-hashed Vite bundles; unhashed
          // public/assets/icons/*.png MUST keep revision hashes so icon updates
          // invalidate returning users' Service Worker precache.
          dontCacheBustURLsMatching: /-[A-Za-z0-9_-]{8}\.(?:js|css)$/,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/assets\//,
            /^\/src\//,
            /^\/@vite\//,
            /^\/node_modules\//,
            /^\/checkout/,
            /^\/payment-return/,
            /^\/auth-callback/,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/api\/(?:quiz-assets\/(?:curriculum|bundle\/[^/?]+|pyq-papers|live-tests)|live-tests\/[^/?]+)\?.*v=/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'static-quiz-data-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 90, // 90 days (version-keyed immutable quiz assets)
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/api\/quiz-assets\/version/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'quiz-version-cache',
                networkTimeoutSeconds: 2,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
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
              urlPattern: /^https:\/\/(?:storage\.googleapis\.com|[^/]+\.supabase\.co\/storage\/v1\/object\/public)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'static-quiz-media-cache',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/api\/pronounce-en-gb/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'static-quiz-media-cache',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url }) => {
                if (url.origin !== self.location.origin) {
                  return false;
                }
                if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/@vite/') || url.pathname.startsWith('/node_modules/')) {
                  return false;
                }
                return (
                  url.pathname.startsWith('/assets/') ||
                  /\.(?:png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot)$/i.test(url.pathname)
                );
              },
              handler: 'CacheFirst',
              options: {
                cacheName: 'static-quiz-media-cache',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' &&
                !/^\/(?:api|checkout|payment-return|auth-callback)/i.test(url.pathname),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'pages-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
                },
              },
            },
            {
              urlPattern: /^https?:\/\/[^/]+\/api\/(sitemap|curriculum-sync|og-crawler)(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-content-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days offline cache for public content only
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      {
        name: 'search-engine-verification-meta',
        transformIndexHtml(html) {
          const gsc = (process.env.VITE_GOOGLE_SITE_VERIFICATION || process.env.GOOGLE_SITE_VERIFICATION || '').trim();
          const bing = (process.env.VITE_BING_SITE_VERIFICATION || process.env.BING_SITE_VERIFICATION || '').trim();
          const escapeAttr = (v: string) =>
            v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const tags: string[] = [];
          if (gsc) tags.push(`    <meta name="google-site-verification" content="${escapeAttr(gsc)}" />`);
          if (bing) tags.push(`    <meta name="msvalidate.01" content="${escapeAttr(bing)}" />`);
          if (tags.length === 0) return html;
          return html.replace('</head>', `${tags.join('\n')}\n  </head>`);
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'lucide-react', 'motion'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        'workbox-window': path.dirname(require.resolve('workbox-window/package.json')),
      },
    },
    optimizeDeps: {
      holdUntilCrawlEnd: true,
      include: [
        'react/jsx-runtime', 
        'react/jsx-dev-runtime', 
        'react-dom/client', 
        'motion/react',
        'motion',
        'lucide-react', 
        'canvas-confetti',
        'dompurify',
        'katex',
        'jspdf',
        'html2canvas',
        'mammoth',
        'react-markdown',
        'remark-gfm',
        'react-window'
      ],
    },
    esbuild: command === 'build'
      ? {
          drop: ['debugger'],
          pure: ['console.log', 'console.debug', 'console.info'],
        }
      : undefined,
    build: {
      // Android 10 (API 29) stock System WebView ships Chromium 74, which fails with SyntaxError on ES2020 `?.` / `??`.
      target: 'chrome74',
      cssTarget: 'chrome74',
      cssMinify: true,
      minify: 'esbuild',
      sourcemap: command === 'build' ? 'hidden' : false,
      modulePreload: {
        polyfill: false,
        resolveDependencies: (_filename, deps) => {
          const skip = [
            'vendor-supabase',
            'supabase-',
            'supabaseSyncService',
            'supabaseSync/',
            'featureAccessService',
            'premiumConfigService',
            'posthogInit',
            'sentryInit',
            'broadcastNotificationService',
            'notificationsStorage',
            'notificationDestinations',
            'localDatabaseEngine',
            'questionsStorage',
            'indexedDbCache',
            'syncStorage',
            'cleanSlate',
            'safeStorage',
            'purify.es',
            'svgSanitizer',
            'examDetector',
            'tableUtils',
            'dedupe',
            'userProfileStorage',
            'api-',
            'curriculumUtils',
            'storage-',
            'routeNavigation',
            'mobileAuthService',
            'siteConfig',
            'versionUtils',
            'timeoutRace',
            'questions-',
            'dist-',
            'esm-',
            'admobService',
            'planManagementService',
            'consent-status.enum',
          ];
          return deps.filter((dep) => !skip.some((token) => dep.includes(token)));
        },
      },
      chunkSizeWarningLimit: 1200,
      rollupOptions: command === 'build' ? {
        output: {
          manualChunks: (id) => {
            if (id.includes('vite/preload-helper') || id.includes('rolldown-runtime')) {
              return 'vite-runtime';
            }
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
          },
        },
      } : {},
    },
    server: {
      hmr: true,
    },
    test: {
      testTimeout: 15000,
      setupFiles: ['tests/setup/offlineSupabase.ts'],
      include: ['src/**/*.{test,spec}.{ts,tsx}', 'tests/**/*.{test,spec}.{ts,tsx}', 'scripts/**/*.{test,spec}.{ts,tsx}'],
      exclude: ['node_modules/**', 'dist/**', 'opencode-antigravity-auth/**'],
    },
  };
});
