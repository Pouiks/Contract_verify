/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Désactiver la télémétrie Next.js (confidentialité)
  telemetry: false,
  // Configuration pour Docker
  output: 'standalone',
}

module.exports = nextConfig

