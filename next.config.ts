import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Read from disk by routes: the live office 3D scene and the fonts of the plan PDF.
  outputFileTracingIncludes: {
    "/office/[token]": ["./office/scene.html"],
    // pdfkit picks its standard fonts by name at run time, so the build does not see them by itself.
    "/api/plan/pdf": ["./assets/fonts/*.ttf", "./node_modules/pdfkit/js/standard-fonts/**/*"],
    "/api/reels/pdf": ["./assets/fonts/*.ttf", "./node_modules/pdfkit/js/standard-fonts/**/*"],
    "/api/carousels/pdf": ["./assets/fonts/*.ttf", "./node_modules/pdfkit/js/standard-fonts/**/*"]
  },
  // A tile of «Рилс» and one week of the plan have their own addresses but are the same page:
  // the page switches between them without loading, and a refresh from the server keeps what is open.
  async rewrites() {
    return [
      { source: "/:section(new|ready|trial|creative|postponed|trash)", destination: "/?section=:section" },
      { source: "/admin/:section(new|ready|trial|creative|postponed|trash)", destination: "/admin?section=:section" },
      { source: "/plan/:week", destination: "/plan?week=:week" },
      { source: "/admin/plan/:week", destination: "/admin/plan?week=:week" }
    ];
  },
  async redirects() {
    // The Press section used to live at /media.
    return [
      { source: "/media", destination: "/press", permanent: true },
      { source: "/admin/media", destination: "/admin/press", permanent: true },
      // The old print pages of picked reels / carousels: links to them were sent around, so they now give the PDF itself.
      { source: "/print/reels", destination: "/api/reels/pdf", permanent: false },
      { source: "/print/carousels", destination: "/api/carousels/pdf", permanent: false }
    ];
  }
};

export default nextConfig;
