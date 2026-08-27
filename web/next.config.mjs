/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pin the tracing root to web/ itself — the backend's package-lock.json one
  // level up otherwise makes Next.js guess (and warn) about the workspace root.
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
