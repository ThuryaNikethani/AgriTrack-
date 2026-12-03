import { existsSync, readFileSync } from "fs";
import path from "path";
import type { Browser } from "puppeteer-core";
import { formatCell, isNumericFormat, type Report, type ReportSection } from "@/lib/report-format";
import { dictionaries } from "@/i18n/dictionaries";

/**
 * PDF reports rendered by headless Chrome from HTML. Used for Sinhala reports:
 * the react-pdf engine cannot join Sinhala letters correctly, Chrome can.
 */

const GREEN = "#1d632d";

const read64 = (...parts: string[]) => {
  const file = path.join(process.cwd(), ...parts);
  return existsSync(file) ? readFileSync(file).toString("base64") : null;
};

const esc = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function sectionHtml(section: ReportSection, report: Report, noRecords: string) {
  const align = (f?: string) => (isNumericFormat(f as never) ? "num" : "");
  const head = section.columns.map((c) => `<th class="${align(c.format)}">${esc(c.header)}</th>`).join("");
  const rows = section.rows.length
    ? section.rows
        .map((r) => {
          const cls = r._highlight === "danger" ? "danger" : r._highlight === "warning" ? "warning" : "";
          const cells = section.columns
            .map((c) => `<td class="${align(c.format)}">${esc(formatCell(r[c.key], c.format, report.locale))}</td>`)
            .join("");
          return `<tr class="${cls}">${cells}</tr>`;
        })
        .join("")
    : `<tr><td colspan="${section.columns.length}" class="empty">${esc(noRecords)}</td></tr>`;
  const totals = section.totals
    ? `<tfoot><tr>${section.columns
        .map((c) => {
          const v = section.totals?.[c.key];
          const text = v === undefined ? "" : formatCell(v, typeof v === "number" ? c.format : "text", report.locale);
          return `<td class="${align(c.format)}">${esc(text)}</td>`;
        })
        .join("")}</tr></tfoot>`
    : "";
  return `<section>${section.title ? `<h3>${esc(section.title)}</h3>` : ""}<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody>${totals}</table></section>`;
}

export function reportHtml(report: Report): string {
  const t = dictionaries[report.locale].reports.letterhead;
  const logo = read64("public", "athukorala-logo.png");
  const regular = read64("src", "assets", "fonts", "NotoSansSinhala-Regular.ttf");
  const bold = read64("src", "assets", "fonts", "NotoSansSinhala-Bold.ttf");
  const printed = `${t.printedOn}: ${report.generatedAt}${report.printedBy ? ` | ${t.printedBy}: ${report.printedBy}` : ""}`;

  return `<!doctype html>
<html lang="${report.locale}">
<head>
<meta charset="utf-8" />
<title>${esc(report.title)}</title>
<style>
${regular ? `@font-face { font-family: "Report Sinhala"; src: url(data:font/ttf;base64,${regular}) format("truetype"); font-weight: 400; }` : ""}
${bold ? `@font-face { font-family: "Report Sinhala"; src: url(data:font/ttf;base64,${bold}) format("truetype"); font-weight: 700; }` : ""}
* { box-sizing: border-box; }
body { margin: 0; font-family: "Report Sinhala", "Noto Sans", Arial, sans-serif; font-size: 9pt; color: #1f2937; line-height: 1.45; }
.letterhead { display: grid; grid-template-columns: 70pt 1fr 70pt; align-items: center; padding-bottom: 8pt; border-bottom: 3.5pt solid #082410; margin-bottom: 8pt; }
.letterhead img { width: 66pt; height: 66pt; object-fit: contain; }
.letterhead .text { text-align: center; }
.company { font-size: 19pt; font-weight: 700; color: ${GREEN}; }
.title { font-size: 12.5pt; font-weight: 700; color: #111827; margin-top: 4pt; }
.printed { font-size: 8.5pt; color: #4b5563; margin-top: 3pt; }
.filters { text-align: center; font-size: 8.5pt; color: #374151; margin-bottom: 8pt; }
.summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4pt; margin-bottom: 10pt; }
.summary div { padding: 3pt; }
.summary dt { font-size: 7.5pt; color: #6b7280; }
.summary dd { margin: 1pt 0 0; font-size: 10pt; font-weight: 700; }
section { margin-bottom: 10pt; }
h3 { font-size: 10.5pt; margin: 8pt 0 4pt; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: ${GREEN}; color: #fff; font-weight: 700; text-align: left; padding: 3.5pt 4pt; border: 0.5pt solid #d1d5db; }
td { padding: 3.5pt 4pt; border: 0.5pt solid #d1d5db; vertical-align: top; }
.num { text-align: right; white-space: nowrap; }
tr.danger td { background: #fee2e2; }
tr.warning td { background: #fef3c7; }
tfoot td { font-weight: 700; background: #f3f4f6; }
.empty { color: #6b7280; text-align: center; padding: 8pt; }
.note { font-size: 7.5pt; color: #6b7280; margin-top: 4pt; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style>
</head>
<body>
<header class="letterhead">
  ${logo ? `<img src="data:image/png;base64,${logo}" alt="" />` : "<span></span>"}
  <div class="text">
    <div class="company">${esc(t.company)}</div>
    <div class="title">${esc(report.title)} – ${esc(report.period)}</div>
    <div class="printed">${esc(printed)}</div>
  </div>
  <span></span>
</header>
${report.filters.length ? `<p class="filters">${esc(report.filters.join(" | "))}</p>` : ""}
<dl class="summary">${report.summary.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join("")}</dl>
${report.sections.map((s) => sectionHtml(s, report, t.noRecords)).join("")}
${(report.notes ?? []).map((n) => `<p class="note">${esc(n)}</p>`).join("")}
</body>
</html>`;
}

/** Local Chrome / Edge for development on Windows or macOS. */
const LOCAL_BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

async function launchBrowser(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  if (process.platform === "linux") {
    // Vercel / AWS Lambda: Chromium build made for serverless functions.
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    });
  }
  const executablePath = process.env.CHROME_PATH ?? LOCAL_BROWSERS.find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome or Edge found. Set CHROME_PATH to create Sinhala PDF reports.");
  return puppeteer.launch({ executablePath, headless: true });
}

export async function renderReportPdfHtml(report: Report): Promise<Buffer> {
  const wide = report.sections.some((s) => s.columns.length > 6);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setContent(reportHtml(report), { waitUntil: "load" });
    await page.evaluateHandle("document.fonts.ready");
    const pdf = await page.pdf({
      format: "A4",
      landscape: wide,
      printBackground: true,
      margin: { top: "28px", right: "28px", bottom: "40px", left: "28px" },
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      // Latin-only footer: the footer cannot use the page's embedded Sinhala font.
      footerTemplate: `<div style="width:100%;font-size:7px;color:#9ca3af;padding:0 28px;display:flex;justify-content:space-between;font-family:Arial,sans-serif"><span>AgriTrack</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
