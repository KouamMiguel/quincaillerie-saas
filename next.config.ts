import type { NextConfig } from "next";

// Export statique : l'application tourne entièrement dans le navigateur,
// ce qui permet le mode hors ligne (service worker) et un hébergement simple
// sur Netlify. La sécurité des données est assurée par Supabase (RLS).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
