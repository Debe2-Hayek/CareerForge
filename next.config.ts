import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

const noIndexSources = [
  "/api/:path*",
  "/auth/:path*",
  "/login",
  "/register",
  "/forgot-password",
  "/confirm-email",
  "/email-link",
  "/reset-password",
  "/dashboard",
  "/account/:path*",
  "/profile",
  "/features",
  "/career-analysis",
  "/skill-checks",
  "/academic-planner",
  "/learning-roadmap",
  "/learning-roadmap/:path*",
  "/roadmap",
  "/workshops",
  "/projects",
  "/documents",
  "/cv-analysis",
  "/cv/:path*",
  "/portfolio/:path*",
  "/jobs",
  "/applications/:path*",
  "/application-agent",
  "/application-insights",
  "/career-assistant",
  "/graduation-simulator",
  "/p/:path*",
  "/u/:path*",
  "/v/:path*",
  "/certificates/:path*"
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // CV text extraction: load the PDF.js build as published (it relies on Node APIs).
  serverExternalPackages: ["unpdf", "sharp", "tesseract.js", "@langchain/langgraph", "@langchain/core", "langsmith"],
  // Free OCR of proof files: Tesseract starts a worker script and loads WebAssembly from its
  // package folders at run time, which file tracing cannot see.
  // The assistant's search reads its word vectors from disk.
  outputFileTracingIncludes: {
    "/api/v1/assistant": ["./src/data/assistant/*"],
    // Job matching uses the same vectors.
    ...Object.fromEntries(["/jobs", "/dashboard", "/api/v1/jobs", "/learning-roadmap/careers"].map(route => [route, ["./src/data/assistant/*"]])),
    "/api/v1/application-agent": ["./src/data/assistant/*"],
    "/api/v1/learning/adapt-project": ["./src/data/assistant/*"],
    ...Object.fromEntries(["/api/v1/admin/claims/read", "/api/v1/jobs/read"].map(route => [route, ["./node_modules/tesseract.js/**/*", "./node_modules/tesseract.js-core/*.{js,wasm,json}", "./node_modules/{is-url,regenerator-runtime,wasm-feature-detect,bmp-js,zlibjs,node-fetch,whatwg-url,tr46,webidl-conversions}/**/*"]]))
  },
  turbopack: {
    root: process.cwd()
  },
  experimental: {
    agentUpgrade: "security"
  },
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
      ] },
      // Pages get their rule per visit in src/proxy.ts. Pictures skip the proxy, and an SVG opened by itself is a page too.
      { source: "/:path*.:type(svg|png|jpg|jpeg|gif|webp|ico)", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }] },
      { source: "/media/workshops/:file", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      ...noIndexSources.map(source => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
      }))
    ];
  },
  // Trust this computer's actual LAN addresses for development assets/HMR.
  // This does not loosen origin checks for account/profile API mutations.
  allowedDevOrigins: Object.values(networkInterfaces()).flatMap(addresses =>
    addresses?.filter(address => !address.internal && address.family === "IPv4").map(address => address.address) ?? []
  )
};

export default nextConfig;
