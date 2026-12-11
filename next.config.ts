import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The live office route reads its 3D scene from disk (see app/office/[token]/route.ts).
  outputFileTracingIncludes: {
    "/office/[token]": ["./office/scene.html"]
  },
  async redirects() {
    // The Press section used to live at /media.
    return [
      { source: "/media", destination: "/press", permanent: true },
      { source: "/admin/media", destination: "/admin/press", permanent: true }
    ];
  }
};

export default nextConfig;
