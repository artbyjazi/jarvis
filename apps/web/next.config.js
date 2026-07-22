/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @jarvis/shared ships raw .ts (single source of truth for the WS contract); let Next transpile it.
  transpilePackages: ['@jarvis/shared'],
};

module.exports = nextConfig;
