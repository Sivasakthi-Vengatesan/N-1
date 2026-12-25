import type { NextConfig } from 'next';
import path from 'node:path';

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://images.higgs.ai",
  "media-src 'self' blob: https://d8j0ntlcm91z4.cloudfront.net https://d2ol7oe51mr4n9.cloudfront.net",
  "connect-src 'self' http://127.0.0.1:11434 http://127.0.0.1:3282 http://127.0.0.1:3283 https://api.github.com https://cdn.jsdelivr.net https://openrouter.ai https://api.otari.ai https://cocvn157.github.io https://xgbtxy.github.io https://citeguard-desk.netlify.app https://*.cloudfront.net https://images.higgs.ai",
  "frame-src 'self' http://127.0.0.1:3282 http://127.0.0.1:3283 https://sivasakthi-vengatesan.github.io",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/',
          destination: '/landing.html',
        },
      ],
    };
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspHeader },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/(agent-manifest\\.json|agent-network\\.json|links\\.json|actions\\.json|schemas/.*)',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Cache-Control', value: 'public, max-age=300' },
        ],
      },
    ];
  },
  transpilePackages: [
    '@n1/shared',
    '@n1/cryptography',
    '@n1/protocol',
    '@n1/provenance',
    '@n1/contingency',
    '@n1/discovery',
    '@n1/decision-gateway',
    '@n1/evidence-recall',
    '@n1/sdk',
  ],
  reactStrictMode: true,
};

export default nextConfig;
