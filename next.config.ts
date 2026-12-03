import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Report generators run on the Node.js server only.
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  // Ship files the PDF report loads at runtime with the report function: the
  // company logo and pdfkit's built-in fonts (loaded dynamically, so not traced).
  outputFileTracingIncludes: {
    "/api/reports/[format]": ["./public/athukorala-logo.png", "./node_modules/pdfkit/js/standard-fonts/**"],
  },
};

export default nextConfig;
