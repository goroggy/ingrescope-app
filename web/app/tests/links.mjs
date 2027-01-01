// Follows the links inside the built app in headless Chrome and fails if one does not lead to the page that it names.
//   npm run build && npm run test:links [-- --sample 150]
// Every food and every allergen is opened. Of the ingredients and supplements, more than 140,000, a sample of those that the opened pages
// link to is opened; tests/coverage.py checks in the data that all of them exist.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { startServer } from "./server.mjs";

const { values: options } = parseArgs({ options: { sample: { type: "string", default: "150" } } });
const OPENED_IN_FULL = new Set(["food", "allergens"]);
const inside = 'main:not([hidden]) a[href^="#/"]';

// Evenly spread over the list, so that a run can be repeated.
const spread = (list, count) => (list.length <= count ? list
  : Array.from({ length: count }, (_, place) => list[Math.floor((place * list.length) / count)]));

// The list of the pages comes from the data of the tested site, not from the app under test.
const SITE = process.env.TEST_SITE ?? fileURLToPath(new URL("../dist/", import.meta.url));
const READ = "import json, sys, pyarrow.parquet as pq; file, *names = sys.argv[1:]; print(json.dumps([dict(zip(('id', 'name'), row.values())) for row in pq.read_table(file, columns=names).to_pylist()]))";
const rowsOf = (table, id, name) => JSON.parse(execFileSync("python", ["-c", READ, `${SITE}/data/${table}.parquet`, id, name], { maxBuffer: 1e8 }));

const { server, url } = await startServer();
const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
const links = new Map(); // address -> the text of the link
const opened = new Set();
try {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(`${url}#/allergens`);
  await page.locator("main:not([hidden])").waitFor({ timeout: 90_000 });
  const settled = () => page.waitForFunction(() => !document.body.hasAttribute("aria-busy") && document.getElementById("message").textContent !== "Loading…");

  async function open(address, name) {
    opened.add(address);
    await page.evaluate((hash) => { location.hash = hash; }, address);
    await page.waitForFunction((expected) => {
      const message = document.getElementById("message").textContent;
      if (message.startsWith("Something went wrong"))
        return true;
      return [...document.querySelectorAll("main:not([hidden]) h1, main:not([hidden]) h2")]
        .some((heading) => heading.textContent.replace(/\s+/g, " ").trim().startsWith(expected));
    }, name.replace(/\s+/g, " ").trim(), { timeout: 30_000 });
    await settled();
    const message = await page.locator("#message").innerText();
    assert.equal(message, "", `${name}: ${message}`);
    for (const [target, text] of await page.locator(inside).evaluateAll((nodes) => nodes.map((node) => [node.getAttribute("href"), node.textContent])))
      if (/^#\/\w+\/\d+$/.test(target) && !links.has(target))
        links.set(target, text);
  }

  async function tryToOpen(address, name) {
    try {
      await open(address, name);
    } catch (error) {
      problems.push(`${address} (${name}): ${error.message.split("\n")[0]}`);
    }
  }

  for (const [name, table, id, label] of [["allergens", "allergen", "allergen_id", "allergen_name"], ["food", "food", "food_id", "food_name"]]) {
    const all = rowsOf(table, id, label);
    for (const row of all)
      await tryToOpen(`#/${name}/${row.id}`, row.name);
    console.log(`${name}: ${all.length} pages opened`);
  }
  for (const kind of ["ingredient", "supplements"]) {
    const targets = spread([...links].filter(([address]) => address.startsWith(`#/${kind}/`)), Number(options.sample));
    for (const [address, name] of targets)
      await tryToOpen(address, name);
    console.log(`${kind}: ${targets.length} linked pages opened`);
  }
  const left = [...links].filter(([address]) => OPENED_IN_FULL.has(address.split("/")[1]) && !opened.has(address));
  for (const [address, name] of left)
    problems.push(`${address} (${name}): linked, but not in the list of its kind`);

  // An address that does not exist says so, and the page before does not stay on the screen.
  await page.evaluate(() => { location.hash = "#/food/999999"; });
  await page.waitForFunction(() => document.getElementById("message").textContent.includes("There is no food number 999999"));
  if (await page.locator("main:not([hidden])").count())
    problems.push("#/food/999999: the page before still stands under the error");
  // Substances get merged, so an old link can lead nowhere: the reader has to see that without scrolling.
  await page.goto("about:blank");
  await page.goto(`${url}#/ingredient/999999999`);
  await page.waitForFunction(() => document.getElementById("message").textContent.includes("There is no ingredient number 999999999"));
  const place = await page.locator("#message").boundingBox();
  if (place.y + place.height > page.viewportSize().height)
    problems.push("#/ingredient/999999999: the message stands below the screen");
  await tryToOpen("#/food/2", "Coffee");
} finally {
  await browser.close();
  server.close();
}
for (const problem of problems.slice(0, 40))
  console.log(`FAIL ${problem}`);
console.log(problems.length ? `${problems.length} problems, ${opened.size} pages opened.` : `No problems, ${opened.size} pages opened.`);
process.exit(problems.length ? 1 : 0);
