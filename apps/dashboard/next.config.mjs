const apiBaseUrl = process.env.API_BASE_URL ?? "http://localhost:3456";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiBaseUrl}/api/:path*`,
      },
      {
        source: "/composio/:path*",
        destination: `${apiBaseUrl}/composio/:path*`,
      },
    ];
  },
};

export default nextConfig;
