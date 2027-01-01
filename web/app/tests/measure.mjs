// Measures the Food page, the heaviest one, in headless Chrome: load time, filter time, size, and any request leaving this machine.
//   npm run build && npm run measure [-- --shots <folder>]
import { cpus, totalmem } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { startServer } from "./server.mjs";

const REPEATS = 5;
const NETWORKS = { "this computer": null, "50 Mbit/s": 50, "10 Mbit/s": 10 };
const { values: options } = parseArgs({ options: { shots: { type: "string" } } });

const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];
const megabytes = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

async function openPage(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const outside = [];
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("request", (request) => !request.url().startsWith(url) && /^https?:/.test(request.url()) && outside.push(request.url()));
  await page.goto(`${url}#/food`);
  await page.waitForFunction(() => performance.getEntriesByName("ready").length || !document.getElementById("message").textContent.startsWith("Loading"), null, { timeout: 300_000 });
  const ready = await page.evaluate(() => performance.getEntriesByName("ready")[0]?.startTime);
  if (!ready)
    throw new Error(`Page did not load: ${await page.textContent("#message")} ${problems.join(" ")}`);
  return { page, context, ready, outside, problems };
}

async function timed(page, action) {
  const before = await page.evaluate(() => performance.getEntriesByName("filter").length);
  await action();
  await page.waitForFunction((count) => performance.getEntriesByName("filter").length > count && !document.body.hasAttribute("aria-busy"), before);
  return page.evaluate(() => performance.getEntriesByName("filter").at(-1).duration);
}

const choice = (page, filter, label) =>
  page.locator(`[data-filter="${filter}"] .choice`).filter({ has: page.getByText(label, { exact: true }) }).first();

const SCENARIOS = {
  "food: Milk (Cow)": (page) => choice(page, "food", "Milk (Cow)").click(),
  "food: Coffee": (page) => choice(page, "food", "Coffee").click(),
  "food group: Vegetables": (page) => choice(page, "foodGroup", "Vegetables").click(),
  "taxon: Chordata": (page) => choice(page, "taxonLatin", "Chordata").click(),
  "one compound (first in list)": (page) => page.locator("#compounds .list .choice").first().click(),
  "only quantified": (page) => page.locator('[data-status="quantified"]').click(),
  "only estimated": (page) => page.locator('[data-status="estimated"]').click(),
  "only allergen compounds": (page) => page.locator("#compounds .chips .chip").first().click(),
};

const { server, files, line, url } = await startServer();
const browser = await chromium.launch({ channel: "chrome" });
try {
  console.log(`${cpus()[0].model.trim()}, ${(totalmem() / 2 ** 30).toFixed(0)} GB, Chrome ${browser.version()}`);
  const all = [...files.values()];
  console.log(`Site on disk: ${megabytes(all.reduce((sum, file) => sum + file.size, 0))}, largest file ${megabytes(Math.max(...all.map((file) => file.size)))}`);

  for (const [name, megabits] of Object.entries(NETWORKS)) {
    Object.assign(line, { megabits, sent: 0 });
    const opened = await openPage(browser, url);
    console.log(`First load, ${name}: ${(opened.ready / 1000).toFixed(1)} s, ${megabytes(line.sent)} transferred`);
    await opened.context.close();
  }

  line.megabits = null;
  const { page, outside, problems } = await openPage(browser, url);
  const shoot = async (name) => options.shots && page.screenshot({ path: path.join(options.shots, `${name}.png`) });
  await shoot("all");
  for (const [name, action] of Object.entries(SCENARIOS)) {
    const on = [];
    const off = [];
    for (let repeat = 0; repeat < REPEATS; repeat += 1) {
      on.push(await timed(page, () => action(page)));
      if (repeat === 0)
        await shoot(name.replaceAll(/[^a-z]+/gi, "-"));
      off.push(await timed(page, () => page.click(".show-all")));
    }
    console.log(`${name.padEnd(30)} on ${median(on).toFixed(0).padStart(5)} ms (max ${Math.max(...on).toFixed(0)}), reset ${median(off).toFixed(0).padStart(5)} ms`);
  }
  console.log(`Hosts contacted besides this one: ${[...new Set(outside.map((address) => new URL(address).host))].join(", ") || "none"}`);
  console.log(`Page errors: ${problems.join(" | ") || "none"}`);
} finally {
  await browser.close();
  server.close();
}
