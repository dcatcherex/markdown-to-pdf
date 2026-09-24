// Prints the exact preview page to PDF with a Chromium-based browser.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

let browserPromise = null;

/** Uses a browser already on the computer (Edge on Windows, Chrome elsewhere), so nothing big to download. */
async function launch() {
  const tries = [];
  if (process.env.MD2PDF_BROWSER) tries.push({ executablePath: process.env.MD2PDF_BROWSER });
  if (process.platform === 'win32') tries.push({ channel: 'msedge' }, { channel: 'chrome' });
  else tries.push({ channel: 'chrome' }, { channel: 'msedge' });
  tries.push({}); // Playwright's own Chromium, if installed with `npx playwright install chromium`

  const errors = [];
  for (const opt of tries) {
    try { return await chromium.launch({ headless: true, ...opt }); }
    catch (e) { errors.push(`${JSON.stringify(opt)}: ${String(e.message).split('\n')[0]}`); }
  }
  throw new Error('Could not start a browser. Install Microsoft Edge or Google Chrome, or set MD2PDF_BROWSER to a Chromium executable.\n' + errors.join('\n'));
}

export function getBrowser() {
  if (!browserPromise) browserPromise = launch().catch((e) => { browserPromise = null; throw e; });
  return browserPromise;
}

export async function closeBrowser() {
  if (!browserPromise) return;
  const b = await browserPromise.catch(() => null);
  browserPromise = null;
  if (b) await b.close();
}

/**
 * @param {string} url  the /view URL (mode=print)
 * @param {string} out  output .pdf path
 */
export async function printToPdf(url, out) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 120_000 });
    await page.waitForFunction(() => window.MD2PDF_DONE === true, null, { timeout: 120_000 });
    await page.emulateMedia({ media: 'print' });
    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      outline: true, // PDF bookmarks from headings
      tagged: true,
    });
    fs.writeFileSync(out, pdf);
    const pages = await page.evaluate(() => window.MD2PDF_PAGES);
    return { out, pages, errors };
  } finally {
    await page.close();
  }
}
