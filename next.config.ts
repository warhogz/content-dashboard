import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Read from disk by routes: the live office 3D scene and the fonts of the plan PDF.
  outputFileTracingIncludes: {
    "/office/[token]": ["./office/scene.html"],
    // pdfkit picks its standard fonts by name at run time, so the build does not see them by itself.
    "/api/plan/pdf": ["./assets/fonts/*.ttf", "./node_modules/pdfkit/js/standard-fonts/**/*"]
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
