/** @type {import("next").NextConfig} */
const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: {
    // Keep Turbopack from selecting a parent workspace.
    root: __dirname,
  },
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@sparticuz/chromium/**/*"],
  },
  outputFileTracingExcludes: {
    // Keep PDF bundles from tracing docs and config files.
    "/tracker/report": [
      "./docs/**/*",
      "./README.md",
      "./CONTRIBUTING.md",
      "./components.json",
      "./eslint.config.mjs",
      "./tailwind.config.ts",
      "./tsconfig.json",
      "./tsconfig.tsbuildinfo",
      "./vercel.json",
      "./next.config.js",
    ],
  },
  images: {
    qualities: [75, 100],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
  compress: true,
  async headers() {
    const enforceHttps = process.env.NODE_ENV === "production";

    // Baseline browser and cache safety headers.
    const securityHeaders = [
      {
        key: "X-DNS-Prefetch-Control",
        value: "off",
      },
      {
        key: "X-Frame-Options",
        value: "SAMEORIGIN",
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
      },
      {
        key: "Permissions-Policy",
        value:
          'camera=(self "https://meet.jit.si"), microphone=(self "https://meet.jit.si"), geolocation=(self), interest-cohort=()',
      },
      {
        key: "X-XSS-Protection",
        value: "0",
      },
      {
        key: "X-Permitted-Cross-Domain-Policies",
        value: "none",
      },
    ];

    if (enforceHttps) {
      securityHeaders.splice(1, 0, {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      });
    }

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/api/health/:path*",
        headers: [
          ...securityHeaders,
          {
            key: "Cache-Control",
            value: "no-store",
          },
        ],
      },
      {
        source: "/api/auth/:path*",
        headers: [
          ...securityHeaders,
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          ...securityHeaders,
          {
            key: "Cache-Control",
            value: "private, no-store",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
