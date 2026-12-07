import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, skipTrailingSlashRedirect: true, async rewrites() {
  const origin = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';
  return [{ source:'/api/:path*', destination:origin + '/api/:path*' }];
}}; 
export default config;
