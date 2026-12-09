import { ARTICLE_MERGES, ARTICLE_REDIRECTS } from './src/lib/sports-hub-article-redirects';
import type {NextConfig} from 'next';

const configuredDistribution = process.env.NEXT_PUBLIC_APP_DISTRIBUTION;
if (configuredDistribution && configuredDistribution !== 'web' && configuredDistribution !== 'store') {
  throw new Error('NEXT_PUBLIC_APP_DISTRIBUTION must be either "web" or "store".');
}
const appDistribution = configuredDistribution || 'web';

const localEmulatorConnectSources =
  process.env.NODE_ENV !== 'production' &&
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true'
    ? ` http://127.0.0.1:${process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT || 8080} http://127.0.0.1:${process.env.NEXT_PUBLIC_AUTH_EMULATOR_PORT || 9099} http://127.0.0.1:${process.env.NEXT_PUBLIC_STORAGE_EMULATOR_PORT || 9199} http://localhost:${process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT || 8080} http://localhost:${process.env.NEXT_PUBLIC_AUTH_EMULATOR_PORT || 9099} http://localhost:${process.env.NEXT_PUBLIC_STORAGE_EMULATOR_PORT || 9199}`
    : '';
const localEmulatorMediaSources = localEmulatorConnectSources
  ? ` http://127.0.0.1:${process.env.NEXT_PUBLIC_STORAGE_EMULATOR_PORT || 9199} http://localhost:${process.env.NEXT_PUBLIC_STORAGE_EMULATOR_PORT || 9199}`
  : '';

/** Security headers applied to every response. */
const securityHeaders = [
  // Prevent browsers from guessing MIME type — blocks MIME-sniffing attacks
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Prevent clickjacking — disallow framing by any other origin
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  // Strict referrer — only send origin, not full URL, on cross-origin requests
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Disable legacy browser features not needed by this app
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  // Force HTTPS for 1 year (enabled in production only; must not break dev)
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  // Content Security Policy
  // - Firebase Auth, Firestore, Storage: *.googleapis.com, *.firebaseapp.com, *.firebase.com
  // - Stripe checkout: js.stripe.com, checkout.stripe.com
  // - freeimage.host: used as frame upload proxy
  // - data: required for canvas/FFmpeg blobs
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      // Stripe Connect requires connect-js.stripe.com in script-src
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : ''} https://apis.google.com https://www.gstatic.com js.stripe.com connect-js.stripe.com *.stripe.com https://in.heycatch.ai elfsightcdn.com *.elfsightcdn.com`,
      "style-src 'self' 'unsafe-inline' fonts.googleapis.com",
      "font-src 'self' fonts.gstatic.com",
      `img-src 'self' data: blob: https: storage.googleapis.com *.firebasestorage.app placehold.co images.unsplash.com picsum.photos api.dicebear.com freeimage.host${localEmulatorMediaSources}`,
      `media-src 'self' blob: data: https: storage.googleapis.com *.firebasestorage.app${localEmulatorMediaSources}`,
      // Stripe Connect needs several stripe.com subdomains for its onboarding iframe/XHR
      `connect-src 'self' https://in.heycatch.ai https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com https://*.firebaseapp.com https://api.stripe.com https://*.stripe.com https://freeimage.host wss://*.firebaseio.com elfsight.com *.elfsight.com elfsightcdn.com *.elfsightcdn.com https://wttr.in https://nominatim.openstreetmap.org${localEmulatorConnectSources}`,
      // Stripe Connect onboarding is iframe-based
      "frame-src 'self' blob: https://*.firebaseapp.com js.stripe.com connect-js.stripe.com *.stripe.com checkout.stripe.com hooks.stripe.com elfsight.com *.elfsight.com elfsightcdn.com *.elfsightcdn.com youtube.com *.youtube.com youtu.be *.youtu.be www.youtube-nocookie.com player.vimeo.com",
      "worker-src 'self' blob:",
      "child-src 'self' blob:",
    ].join('; '),
  },
];

const embedSecurityHeaders = securityHeaders
  .filter(header => header.key !== 'X-Frame-Options')
  .map(header => header.key === 'Content-Security-Policy'
    ? { ...header, value: `${header.value}; frame-ancestors *` }
    : header);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // App Hosting provides FIREBASE_WEBAPP_CONFIG at build time. Expose only
  // that public web-SDK configuration to the browser bundle so each backend
  // connects to its own Firebase project instead of the local fallback.
  env: {
    NEXT_PUBLIC_APP_DISTRIBUTION: appDistribution,
    NEXT_PUBLIC_FIREBASE_WEBAPP_CONFIG:
      process.env.VERCEL_ENV === 'production'
        ? ''
        : process.env.FIREBASE_WEBAPP_CONFIG ??
          process.env.NEXT_PUBLIC_FIREBASE_WEBAPP_CONFIG ??
          '',
  },
  typescript: {
    // Type checking is now enabled. Both project-level TS errors were fixed:
    // 1. games/page.tsx: added missing useToast import
    // 2. team-provider.tsx: added notificationsEnabled to UserProfile type
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'placehold.co', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'picsum.photos', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'api.dicebear.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'storage.googleapis.com', port: '', pathname: '/**' },
    ],
    // Use modern AVIF format first, WebP as fallback
    formats: ['image/avif', 'image/webp'],
  },

  // ─── Bundle size: tree-shake heavy packages to only what's used ───────────
  // This is one of the highest-ROI perf wins available in Next.js 15.
  // lucide-react alone ships 3,000+ icons; without this, they ALL land in the bundle.
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'date-fns',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-avatar',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-collapsible',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-label',
      '@radix-ui/react-menubar',
      '@radix-ui/react-popover',
      '@radix-ui/react-progress',
      '@radix-ui/react-radio-group',
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-select',
      '@radix-ui/react-separator',
      '@radix-ui/react-slider',
      '@radix-ui/react-slot',
      '@radix-ui/react-switch',
      '@radix-ui/react-tabs',
      '@radix-ui/react-toast',
      '@radix-ui/react-tooltip',
    ],
    // Compile pages in a separate worker — prevents main dev server thread
    // from blocking on large page compilations (ChunkLoadError prevention).
    webpackBuildWorker: true,
  },

  // ─── Keep PDF/canvas libs server-side (they're only triggered on-click) ───
  // This removes jspdf (~800KB) and html2canvas (~400KB) from the client bundle entirely.
  serverExternalPackages: ['jspdf', 'html2canvas'],

  async redirects() {
    return [
      ...Object.entries(ARTICLE_REDIRECTS).map(([slug, destination]) => ({
        source: `/sports-hub/articles/${slug}`,
        destination: `/sports-hub/articles/${destination}${(ARTICLE_MERGES[destination] || []).includes(slug) ? `#${slug}` : ''}`,
        permanent: true,
      })),
      { source: '/:l([a-z0-9])', destination: '/?utm_source=heycatch&utm_campaign=:l', permanent: false },
    ];
  },

  // ─── HTTP Security Headers ────────────────────────────────────────────────
  async headers() {
    return [
      {
        // Embed cards are intentionally frameable on external Linktree-style sites.
        source: '/embed/:path*',
        headers: embedSecurityHeaders,
      },
      {
        // Every non-embed route retains strict same-origin framing protection.
        source: '/((?!embed(?:/|$)).*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
