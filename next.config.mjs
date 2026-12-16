const dynamicDevOrigins = [
  '*.run.app',
  '*.googleusercontent.com',
  'localhost',
  '127.0.0.1',
];

if (process.env.APP_URL) {
  try {
    dynamicDevOrigins.push(new URL(process.env.APP_URL).hostname);
  } catch {}
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  allowedDevOrigins: dynamicDevOrigins,
  serverExternalPackages: ['pg', 'firebase-admin', 'nodemailer'],
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
