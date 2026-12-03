/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: true,
  // Keep transpile for workspace packages
  transpilePackages: ['@axycode/hc-ui', '@axycode/hc-contracts'],
};

export default nextConfig;
