// Opens every page of the built app in headless Chrome, on a desktop and a phone, uses it, and fails on any error.
//   npm run build && npm run test:pages [-- --shots <folder>]
import assert from "node:assert/strict";
import path from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { chromium, devices } from "playwright-core";
import { DATA_PACKAGE } from "../src/model/dataPackage.js";
import { startServer } from "./server.mjs";

const { values: options } = parseArgs({ options: { shots: { type: "string" } } });
const SCREENS = {
  desktop: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  phone: { ...devices["Pixel 7"], defaultBrowserType: undefined },
};
// The app promises that no other site sees its visitors, so everything has to come from the app itself.
// Its address is inside the engine's WebAssembly, so the search in the code below does not find it.
const ENGINE_HOST = "duckdb.org";

const search = async (page, label, text) => { await page.locator(`main:not([hidden]) input[aria-label="${label}"]`).fill(text); };
const text = (page) => page.locator("main:not([hidden])").innerText();
const seeContact = async (page) => {
  const address = page.locator('main:not([hidden]) .contact a[href^="mailto:"]');
  await address.scrollIntoViewIfNeeded();
  assert.equal(await address.getAttribute("href"), `mailto:${await address.innerText()}?subject=IngreScope`);
};
const settled = (page) => page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));

async function seeProtein(page) {
  const picture = page.locator('main:not([hidden]) img[alt^="3D structure of a protein"]');
  await picture.waitFor();
  await picture.scrollIntoViewIfNeeded();
  await page.waitForFunction((node) => node.naturalWidth > 0, await picture.elementHandle());
}

// name: [address, what a reader does there, text that has to be on the page then]
const VISITS = {
  start: ["#/start", null, "LLM-ready"],
  "start-contact": ["#/start", seeContact, "gorog.gyorgy@semmelweis.hu"],
  food: ["#/food", null, "What the records are based on"],
  "food-watercress": ["#/food/1146", null, "Nasturtium officinale"],
  "food-without-records": ["#/food/1487", null, "Pollachius virens"],
  // Dr. Duke gives a range; FooDB had made one number of it.
  "food-range": ["#/food/1038", async (page) => {
    await page.locator("main:not([hidden]) td", { hasText: "600–1,750 mg/100 g" }).waitFor();
  }, "source does not say whether the amount is of the fresh or the dried"],
  // 81 g of water in 100 g of the fresh flower, 78 g of carbohydrate in the dried one: hidden at first, and the reason stands beside it.
  "food-impossible-sum": ["#/food/1038", async (page) => {
    const carbohydrate = page.locator("main:not([hidden]) tbody tr", { hasText: /^Carbohydrate/ });
    await page.locator("main:not([hidden]) tbody tr").first().waitFor();
    if (await carbohydrate.count())
      throw new Error("an amount of an impossible sum is shown at first");
    await page.locator('main:not([hidden]) [data-status="doubtful"]').click();
    await carbohydrate.first().waitFor();
  }, "In a plant with much water the two differ several times"],
  "food-allergen": ["#/food/1230", null, "EU allergens of this food"],
  "food-new-drawing": ["#/food/1923", async (page) => {
    await page.locator("main:not([hidden]) figure img").scrollIntoViewIfNeeded(); // pictures load when they come into sight
    await page.waitForFunction(() => document.querySelector("main:not([hidden]) figure img").naturalWidth > 0);
  }, "new drawing, not a period plate"],
  ingredient: ["#/ingredient", (page) => search(page, "Name or synonym", "caffeine"), "Caffeine"],
  "ingredient-total": ["#/ingredient", async (page) => {
    await search(page, "Name or synonym", "vitamin e");
    for (const name of [/^Vitamin E/, /^alpha-Tocopherol(?! )/])
      await page.locator("main:not([hidden]) .choice", { hasText: name }).first().waitFor();
    await page.locator("main:not([hidden]) .choice", { hasText: /^alpha-Tocopherol(?! )/ }).first().click();
    await page.locator("main:not([hidden]) .separate-record a", { hasText: "Vitamin E" }).click();
    await page.locator("main:not([hidden]) h1", { hasText: /^Vitamin E$/ }).waitFor();
  }, "alpha-Tocopherol, one part of it, is recorded separately. See alpha-Tocopherol ("],
  "ingredient-products": ["#/ingredient", async (page) => {
    await search(page, "Name or synonym", "caffeine");
    await page.locator("main:not([hidden]) .choice", { hasText: /^Caffeine/ }).first().click();
    await page.getByRole("columnheader", { name: "Ingredient on the label" }).waitFor({ timeout: 60_000 });
  }, "Open Database License"],
  supplements: ["#/supplements", (page) => search(page, "Ingredient", "valerian"), "Products and doses"],
  "supplements-protein": ["#/supplements", async (page) => {
    await search(page, "Ingredient", "bromelain");
    await seeProtein(page);
  }, "PDB 6YCG"],
  "ingredient-protein": ["#/ingredient", async (page) => {
    await search(page, "Name or synonym", "lactoferrin");
    await seeProtein(page);
  }, "PDB 1BLF"],
  "supplements-formula": ["#/supplements", async (page) => {
    await search(page, "Ingredient", "caffeine");
    const formula = page.locator('main:not([hidden]) img[alt="Structural formula of Caffeine"]');
    await formula.waitFor();
    await formula.scrollIntoViewIfNeeded();
    await page.waitForFunction((node) => node.naturalWidth > 0, await formula.elementHandle());
  }, "PubChem"],
  "supplements-plate": ["#/supplements", async (page) => {
    await search(page, "Ingredient", "ginger");
    const plate = page.locator('main:not([hidden]) .source-section img');
    await plate.waitFor();
    await plate.scrollIntoViewIfNeeded();
    await page.waitForFunction((node) => node.naturalWidth > 0, await plate.elementHandle());
  }, "Shows: Zingiber officinale"],
  allergens: ["#/allergens", (page) => page.locator("main:not([hidden]) .bar", { hasText: "Fish" }).first().click(), "Food labelling"],
  cosmetics: ["#/cosmetics", async (page) => {
    await search(page, "INCI name, English name or CAS number", "limonene");
    await page.locator("main:not([hidden]) .text-button", { hasText: /^LIMONENE$/ }).click();
  }, "Annex III"],
  "cosmetics-derivative": ["#/cosmetics", async (page) => {
    await search(page, "INCI name, English name or CAS number", "jojoba alcohol");
    await page.waitForTimeout(350);
    await settled(page);
    await page.locator("main:not([hidden]) .text-button", { hasText: /^JOJOBA ALCOHOL$/ }).click();
    await settled(page);
    await page.locator("main:not([hidden]) .source-section").first().scrollIntoViewIfNeeded();
  }, "Made from or with"],
  "supplements-named": ["#/supplements", async (page) => {
    await search(page, "Ingredient", "gotu kola");
    await page.waitForTimeout(350);
    await settled(page);
    await page.locator("main:not([hidden]) .source-section").first().scrollIntoViewIfNeeded();
  }, "What the label names"],
  "cosmetics-opinions": ["#/cosmetics", async (page) => {
    await search(page, "INCI name, English name or CAS number", "hydrogen peroxide");
    await page.waitForTimeout(350); // longer than the delay of the search box
    await settled(page);
    await page.locator("main:not([hidden]) .text-button", { hasText: /^HYDROGEN PEROXIDE$/ }).click();
    await settled(page);
    await page.locator("main:not([hidden]) .opinion-section").scrollIntoViewIfNeeded();
  }, "Opinions of the EU's scientific committee"],
  // CosIng ties sodium iodate to the entry of a UV filter: our remark stands beside it.
  "cosmetics-remark": ["#/cosmetics", async (page) => {
    await search(page, "INCI name, English name or CAS number", "SODIUM IODATE");
    await page.waitForTimeout(350);
    await settled(page);
    await page.locator("main:not([hidden]) .text-button", { hasText: /^SODIUM IODATE$/ }).click();
  }, "Remark of IngreScope: Probably an error in CosIng"],
  // An ingredient in two annexes: the filter on the second one finds it, and its page shows both with the condition.
  // The last visit to this page, because its filter stays on.
  "cosmetics-annexes": ["#/cosmetics", async (page) => {
    await search(page, "INCI name, English name or CAS number", "CI 42510");
    await page.waitForTimeout(350);
    await settled(page);
    await page.locator("main:not([hidden])").getByText("Annex IV - Colorants", { exact: true }).first().click();
    await settled(page);
    await page.locator("main:not([hidden]) .text-button", { hasText: /^CI 42510$/ }).click();
    await page.locator("main:not([hidden]) h3", { hasText: "Annex II - Prohibited under a condition, entry 1329" }).waitFor();
    await page.locator("main:not([hidden]) h3", { hasText: /^Annex IV - Colorants, entry/ }).waitFor();
  }, "when used as a substance in hair dye products"],
  claims: ["#/claims", (page) => search(page, "Claim, nutrient, food or ingredient", "magnesium"), "Conditions of use"],
  "ingredient-claims": ["#/ingredient/362", (page) => page.getByRole("heading", { name: "EU health claims" }).scrollIntoViewIfNeeded(), "Authorised in the EU"],
  sources: ["#/sources", null, "Required citations"],
  "sources-citation": ["#/sources", (page) => page.locator("#citation").scrollIntoViewIfNeeded(), `https://doi.org/${DATA_PACKAGE.doi}`],
  "sources-contact": ["#/sources", seeContact, "gorog.gyorgy@semmelweis.hu"],
};

const { server, files, url } = await startServer();
// A host that no built file names was not called by the app but by software on this computer, such as an ad blocker.
const code = [...files.values()].filter(({ headers }) => /javascript|html|css/.test(headers["Content-Type"]))
  .map(({ body }) => gunzipSync(body).toString()).join();
const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
try {
  for (const [screen, settings] of Object.entries(SCREENS)) {
    const page = await (await browser.newContext(settings)).newPage();
    page.on("pageerror", (error) => problems.push(`${screen}: ${error.message}`));
    page.on("console", (entry) => entry.type() === "error" && problems.push(`${screen}: ${entry.text()}`));
    page.on("request", (request) => {
      const { protocol, host } = new URL(request.url());
      if (protocol.startsWith("http") && !request.url().startsWith(url) && (code.includes(host) || host.endsWith(ENGINE_HOST)))
        problems.push(`${screen}: request to ${host}`);
    });
    for (const [name, [address, action, expected]] of Object.entries(VISITS)) {
      const started = performance.now();
      try {
        await page.goto(url + address);
        await page.locator("main:not([hidden])").waitFor({ timeout: 90_000 });
        await settled(page);
        if (action) {
          await action(page);
          await page.waitForTimeout(400);
          await settled(page);
        }
        const content = await text(page);
        assert.ok(content.includes(expected), `"${expected}" is not on the page`);
        assert.ok(!/undefined|NaN|\[object/.test(content), `broken text: ${/.{30}(undefined|NaN|\[object).{30}/s.exec(content)?.[0]}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 1, `the page is ${overflow} px wider than the screen`);
        console.log(`ok   ${screen} ${name} ${((performance.now() - started) / 1000).toFixed(1)} s`);
      } catch (error) {
        problems.push(`${screen} ${name}: ${error.message.split("\n")[0]}; message on the page: ${await page.locator("#message").innerText()}`);
        console.log(`FAIL ${screen} ${name}`);
      }
      if (options.shots)
        await page.screenshot({ path: path.join(options.shots, `${screen}-${name}.png`) });
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `${problems.length} problems:\n${[...new Set(problems)].join("\n")}` : "No problems.");
process.exitCode = problems.length ? 1 : 0;
