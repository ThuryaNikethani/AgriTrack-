import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Harvest forms can carry photos (shrunk in the browser first; Vercel accepts up to 4.5 MB).
    serverActions: { bodySizeLimit: "4mb" },
  },
  // Report generators run on the Node.js server only.
  serverExternalPackages: ["@react-pdf/renderer", "exceljs", "@sparticuz/chromium", "puppeteer-core"],
  // Ship files the report function loads at runtime: the company logo, pdfkit's
  // built-in fonts, the Sinhala fonts and the serverless Chromium used for Sinhala PDFs.
  outputFileTracingIncludes: {
    "/api/reports/[format]": [
      "./public/athukorala-logo.png",
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./src/assets/fonts/**",
      "./node_modules/@sparticuz/chromium/bin/**",
    ],
  },
};

export default nextConfig;
