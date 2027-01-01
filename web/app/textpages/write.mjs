// Writes the text pages and the sitemap into the built app: npm run textpages. Part of npm run build, so every release gets them from its own data.
// The pages are drawn in headless Chrome, because that is where the app's own modules run.
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = path.join(ROOT, "dist");
const BATCH = 50;
// The address the pages are published at; search engines need it in full.
const { homepage: site } = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
const { exported_on: exportedOn } = JSON.parse(await readFile(path.join(DIST, "data", "manifest.json"), "utf8"));
if (!site?.endsWith("/") || !exportedOn)
  throw new Error("package.json needs a homepage that ends in /, and the manifest of the data the day of the export");

const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto(new URL("textpages/blank.html", server.resolvedUrls.local[0]).href);
  const requests = await page.evaluate(async () => {
    window.pages = await import("/textpages/pages.js");
    return window.pages.prepare();
  });
  for (const folder of ["food", "ingredient"])
    await rm(path.join(DIST, folder), { recursive: true, force: true });
  const addresses = [];
  let bytes = 0;
  for (let start = 0; start < requests.length; start += BATCH) {
    const drawn = await page.evaluate(([batch, address]) => window.pages.render(batch, address), [requests.slice(start, start + BATCH), site]);
    for (const { address, html } of drawn) {
      await mkdir(path.join(DIST, address), { recursive: true });
      await writeFile(path.join(DIST, address, "index.html"), html);
      addresses.push(address);
      bytes += Buffer.byteLength(html);
    }
  }
  const entries = ["", ...addresses].map((address) => `<url><loc>${new URL(address, site).href}</loc><lastmod>${exportedOn}</lastmod></url>`);
  await writeFile(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`);
  await copyFile(path.join(ROOT, "textpages", "text-pages.css"), path.join(DIST, "text-pages.css"));
  console.log(`${addresses.length} text pages, ${(bytes / 1e6).toFixed(1)} MB, and sitemap.xml -> ${DIST}`);
} finally {
  await browser.close();
  await server.close();
}
