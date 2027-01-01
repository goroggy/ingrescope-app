// Checks in headless Chrome that every filter narrows every list and table of its page, its own list too, that the counts
// beside the choices are what a click on them gives,
// and that choosing one or several items works with the mouse, the keyboard and a finger.
//   npm run build && npm run test:filters
import assert from "node:assert/strict";
import { chromium, devices } from "playwright-core";
import { startServer } from "./server.mjs";

const MAIN = "main:not([hidden])";
const list = (title) => `${MAIN} section[aria-label="${title}"]`;

// total: where the page says how many results there are, and for which lists the count of a choice is that number.
// lists: the filter lists, each with the item to pick. chips: other filters. shows: what else has to follow.
// own: the parts that belong to a chip, so they do not have to follow it. No food has doubtful amounts only, so the
// lists of foods stay as they are when these are switched on.
// A pick in the main list opens the data sheet beside it. This list does not narrow itself, or nobody would find it again.
const MAIN_LISTS = new Set(["Ingredients", "Ingredients on labels"]);
const PAGES = {
  food: {
    lists: {
      "Food group": "Milk and milk products", "Food subgroup": "Fermented milk products", Food: "Milk (Cow)", "Taxon (Latin)": "Chordata",
      "Taxon (English)": "Arthropods", "Species (Latin)": "Bos taurus", "Species (English)": "Domestic cattle", Compounds: "Cholesterol",
    },
    chips: { quantified: `${MAIN} [data-status="quantified"]`, estimated: `${MAIN} [data-status="estimated"]`, "measured as zero": `${MAIN} [data-status="zero"]`, doubtful: `${MAIN} [data-status="doubtful"]`, allergen: `${MAIN} #compounds .chips .chip >> nth=0` },
    own: {
      quantified: ["basis"], estimated: ["basis"], "measured as zero": ["basis"],
      doubtful: ["basis", "Food group", "Food subgroup", "Food", "Taxon (Latin)", "Taxon (English)", "Species (Latin)", "Species (English)"],
    },
    totals: [
      [["Food group", "Food subgroup", "Taxon (Latin)", "Taxon (English)", "Species (Latin)", "Species (English)"], `${MAIN} .tile >> nth=0`],
      [["Compounds"], `${MAIN} .tile >> nth=2`],
    ],
    shows: { tiles: `${MAIN} #tiles`, basis: `${MAIN} #status`, records: `${MAIN} #measurements` },
  },
  ingredient: {
    lists: { "Chemical family": "Benzenoids", "Function in the body or in use": "Antioxidants", Ingredients: "Riboflavine" },
    chips: { allergens: `${MAIN} [data-key="allergens"]` },
    searches: { "Name or synonym": "caffeine" },
    totals: [[["Chemical family", "Function in the body or in use"], `${list("Ingredients")} h2 .note`]],
    shows: { card: `${MAIN} .card h1` },
  },
  supplements: {
    lists: { Category: "bacteria", "Chemical family": "Benzenoids", Brand: "NOW", "Ingredients on labels": "Zinc" },
    searches: { "Products that contain…": "sleep", Ingredient: "valerian" },
    totals: [
      [["Category", "Chemical family"], `${list("Ingredients on labels")} h2 .note`],
      [["Ingredients on labels"], `${MAIN} .card dt:text-matches("^Products?$") + dd`],
    ],
    shows: { card: `${MAIN} .card` },
  },
  cosmetics: {
    lists: { "EU status": "Annex III - Restricted", Function: "perfuming" },
    chips: { allergens: `${MAIN} [data-key="allergens"]`, "a row": `${MAIN} .text-button >> nth=2` },
    own: { "a row": ["ingredients"] },
    release: { "a row": `${MAIN} .text-button[aria-pressed="true"]` },
    totals: [[["EU status", "Function"], `${MAIN} .card h2 .note`]],
    searches: { "INCI name, English name or CAS number": "limonene" },
    shows: { ingredients: `${MAIN} .card table` },
  },
  claims: {
    lists: { Status: "Not authorised in the EU", "Kind of claim": "Art. 14(1)(a): reduction of a disease risk", "Claim about": "Zinc" },
    searches: { "Claim, nutrient, food or ingredient": "blood pressure" },
    totals: [[["Status", "Kind of claim", "Claim about"], `${MAIN} .tall h2 .note >> nth=-1`]],
    shows: { claims: `${MAIN} .claim-list` },
  },
};

const { server, url } = await startServer();
const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
let checked = 0;

function check(isRight, text) {
  checked += 1;
  if (!isRight)
    problems.push(text);
}

const settled = async (page) => {
  await page.waitForTimeout(350); // longer than the delay of the search boxes
  await page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));
};
const open = async (settings, address) => {
  const page = await (await browser.newContext(settings)).newPage();
  page.on("pageerror", (error) => problems.push(`${address}: ${error.message}`));
  page.on("console", (entry) => entry.type() === "error" && problems.push(`${address}: ${entry.text()}`));
  await page.goto(url + address);
  await page.locator(MAIN).waitFor({ timeout: 90_000 });
  await settled(page);
  return page;
};
const showAll = async (page) => {
  const button = page.locator(".show-all");
  if (await button.isVisible())
    await button.click();
};
const item = (page, title, name) => page.locator(`${list(title)} .list button[data-key]`).and(
  page.locator(`button:has(.label:text-is("${name}")), button[aria-label^="${name}: "]`)).first();
// Brings the other options of a list back, if it is narrowed to what is chosen.
const showOthers = async (page, title) => {
  const button = page.locator(`${title ? list(title) : MAIN} .other-options[aria-expanded="false"]`);
  if (!await button.count())
    return;
  await button.first().click();
  await settled(page);
};
const chosen = (page, title) => page.locator(`${list(title)} .list [aria-pressed="true"]`).evaluateAll((nodes) =>
  nodes.map((node) => node.querySelector(".label")?.textContent ?? node.getAttribute("aria-label")));
// The text of a list or a table, with the counts.
const content = (page, selector) => page.locator(selector).first().evaluate((node) =>
  (node.querySelector("[data-key]:not(.sort)") ? [...node.querySelectorAll("[data-key]:not(.other-options, .sort)")].map((entry) => entry.title || entry.textContent) : [node.textContent]).join("|"));

async function checkPage(name, { lists, chips = {}, release = {}, searches = {}, own = {}, shows }) {
  const page = await open({ viewport: { width: 1600, height: 900 } }, `#/${name}`);
  const parts = { ...Object.fromEntries(Object.keys(lists).map((title) => [title, `${list(title)} .list`])), ...shows };
  const read = async () => Object.fromEntries(await Promise.all(Object.entries(parts).map(async ([key, selector]) => [key, await content(page, selector)])));
  const start = await read();
  const filters = {
    ...Object.fromEntries(Object.entries(lists).map(([title, value]) => [title, () => item(page, title, value).click()])),
    ...Object.fromEntries(Object.entries(chips).map(([title, selector]) => [title, (isOn) => page.locator(isOn ? selector : release[title] ?? selector).click()])),
    ...Object.fromEntries(Object.entries(searches).map(([title, text]) => [title, (isOn) =>
      page.locator(`${MAIN} input[aria-label="${title}"]`).fill(isOn ? text : "")])),
  };
  for (const [filter, act] of Object.entries(filters)) {
    await act(true);
    await settled(page);
    const now = await read();
    for (const part of Object.keys(parts))
      if (part === filter && MAIN_LISTS.has(part))
        check((await chosen(page, part)).length === 1 && now[part] === start[part], `${name}: a pick in "${filter}" changes the list itself`);
      else if (part === filter) {
        const label = page.locator(`${list(part)} .list [aria-pressed]:not([aria-pressed="true"]):not(.expander)`);
        check((await chosen(page, part)).length === 1, `${name}: the choice in "${filter}" is out of sight`);
        // In a tree the levels above and below the chosen item stay.
        check(await page.locator(`${list(part)} .expander`).count() > 0 || await label.count() === 0 || /family/.test(part), `${name}: "${filter}" does not narrow its own list`);
        check(now[part].split("|").length < start[part].split("|").length, `${name}: "${filter}" leaves its own list as long as before`);
        await showOthers(page, part);
        const open = await content(page, parts[part]);
        check(start[part].split("|").every((entry) => open.split("|").includes(entry)), `${name}: "${filter}" lacks an option after "Show other options"`);
      }
      else if (!own[filter]?.includes(part))
        check(now[part] !== start[part], `${name}: "${filter}" does not change "${part}"`);
    await act(false);
    await settled(page);
    const after = await read();
    for (const part of Object.keys(lists))
      check(after[part] === start[part], `${name}: "${part}" is not as before after "${filter}" is cleared`);
    // The same filter let go by its own tag, and by "Show all".
    const tags = page.locator(".filter-bar .chip");
    check(!await page.locator(".show-all").isVisible(), `${name}: "Show all" shows without a filter, after "${filter}"`);
    for (const [way, letGo] of [["its tag", () => tags.first().click()], ["Show all", () => page.locator(".show-all").click()]]) {
      await act(true);
      await settled(page);
      check(await tags.count() === 1, `${name}: "${filter}" has ${await tags.count()} tags`);
      await letGo();
      await settled(page);
      const restored = await read();
      for (const part of Object.keys(parts))
        check(restored[part] === start[part], `${name}: "${part}" is not as before after "${filter}" is let go by ${way}`);
      check(!await page.locator(".show-all").isVisible(), `${name}: "Show all" stays after "${filter}" is let go by ${way}`);
    }
  }
  // Two filters and every search box at once.
  const actions = Object.values(filters);
  await actions[0](true);
  await settled(page);
  for (const box of await page.locator(`${MAIN} input[type="search"]`).all())
    await box.fill("a");
  await settled(page);
  const place = () => page.locator(".show-all").evaluate((node) => { const box = node.getBoundingClientRect(); return `${box.x},${box.y}`; });
  const before = await place();
  await page.evaluate(() => window.scrollBy(0, 400));
  check(await place() === before, `${name}: "Show all" moves while scrolling`);
  await showAll(page);
  await settled(page);
  const cleared = await read();
  for (const part of Object.keys(parts))
    check(cleared[part] === start[part], `${name}: "${part}" is not as at the start after "Show all" with several filters`);
  check((await page.locator(`${MAIN} input[type="search"]`).evaluateAll((boxes) => boxes.map((box) => box.value).join(""))) === "", `${name}: a search text stays after "Show all"`);
  console.log(`${name}: ${Object.keys(filters).length} filters on ${Object.keys(parts).length} parts`);
  await page.context().close();
}

// With one or two filters on, the count beside a choice has to be the number of results that a click on it gives.
async function checkCounts(name, { lists, totals }) {
  const page = await open({ viewport: { width: 1600, height: 900 } }, `#/${name}`);
  const total = async (selector) => {
    const text = await page.locator(selector).first().innerText();
    return Number((text.match(/of ([\d,]+)$/) ?? text.match(/([\d,]+)/))[1].replaceAll(",", ""));
  };
  const options = (title) => page.locator(`${list(title)} .list [data-key][aria-pressed="false"]`).evaluateAll((nodes) => nodes.map((node) => ({
    key: node.dataset.key, count: Number((node.querySelector(".count")?.textContent || node.title.split(": ").at(-1)).replaceAll(",", "")),
  })));
  const button = (title, key) => page.locator(`${list(title)} .list [data-key=${JSON.stringify(key)}][aria-pressed]`);
  const names = Object.keys(lists);
  let compared = 0;
  const compare = async (target, selector, before) => {
    const found = (await options(target)).filter(({ count }) => count > 0);
    for (const { key, count } of [found[0], found[Math.floor(found.length / 2)]].filter(Boolean)) {
      await button(target, key).click();
      await settled(page);
      const result = await total(selector);
      check(result === count, `${name}: with ${before}, "${target}" says ${count} for ${key}, a click on it gives ${result}`);
      check((await chosen(page, target)).length === 1, `${name}: with ${before}, ${key} is out of sight in "${target}" after the click`);
      compared += 1;
      await button(target, key).click();
      await settled(page);
    }
  };
  for (const [targets, selector] of totals)
    for (const target of targets)
      for (const first of names.filter((title) => title !== target && !MAIN_LISTS.has(title))) {
        await showAll(page);
        await settled(page);
        await item(page, first, lists[first]).click();
        await settled(page);
        await compare(target, selector, `"${first}"`);
        // A second filter: whatever is still possible beside the first.
        const second = names.find((title) => title !== target && title !== first && !MAIN_LISTS.has(title));
        const more = second ? (await options(second)).find(({ count }) => count > 0) : undefined;
        if (!more)
          continue;
        await button(second, more.key).click();
        await settled(page);
        await compare(target, selector, `"${first}" and "${second}"`);
      }
  check(compared > 0, `${name}: no count was compared`);
  console.log(`${name}: ${compared} counts are what a click on them gives`);
  await page.context().close();
}

// Example: gelatin and glycine. Each list keeps only what is chosen, and its title says so.
async function checkNarrowing() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/food");
  const labels = (title) => page.locator(`${list(title)} .choice .label`).allInnerTexts();
  const expect = async (title, wanted, step) => {
    const now = await labels(title);
    check(now.join() === wanted.join(), `${step}: "${title}" shows ${now.slice(0, 4).join(", ")} (${now.length}), expected ${wanted.join(", ")}`);
  };
  await item(page, "Food", "Gelatin").click();
  await settled(page);
  await expect("Food", ["Gelatin"], "gelatin");
  await item(page, "Compounds", "Glycine").click();
  await settled(page);
  await expect("Food", ["Gelatin"], "gelatin and glycine");
  await expect("Compounds", ["Glycine"], "gelatin and glycine");
  const inTitle = await page.locator(`${list("Compounds")} h2 .note`).innerText();
  const inTile = await page.locator(`${MAIN} .tile >> nth=1`).locator("strong").innerText();
  check(inTitle === "1" && inTile === "1", `the title says ${inTitle} compounds, the tile ${inTile}`);
  await showOthers(page, "Food");
  const open_ = await labels("Food");
  check(open_[0] === "Gelatin" && open_.length > 100, "the other foods do not come back, or the chosen one is not on top");
  await item(page, "Food", "Agar").click({ modifiers: ["Control"] }).catch(() => {});
  await page.locator(`${list("Food")} .choice`).nth(1).click({ modifiers: ["Control"] });
  await settled(page);
  check((await chosen(page, "Food")).length >= 2 && (await labels("Food")).length > 100, "Ctrl+click closes the other options");
  await page.locator(`${list("Food")} .other-options`).click();
  check((await labels("Food")).length === (await chosen(page, "Food")).length, "\"Hide other options\" leaves others in the list");
  await page.locator(`${list("Compounds")} input`).fill("alan");
  await settled(page);
  const found = await labels("Compounds");
  check(found[0] === "Glycine" && found.some((label) => label.includes("Alanine")), "a search does not bring the other options back");
  // A chosen item deep in a tree stays in sight, and only its own branch.
  await showAll(page);
  await settled(page);
  await page.locator(`${list("Taxon (Latin)")} input`).fill("Bos");
  await settled(page);
  await item(page, "Taxon (Latin)", "Bos").click();
  await settled(page);
  await page.locator(`${list("Taxon (Latin)")} input`).fill("");
  await settled(page);
  await expect("Taxon (Latin)", ["Chordata", "Mammalia", "Artiodactyla", "Bovidae", "Bos"], "a genus");
  await page.context().close();
  // With a brand chosen, the ingredients count the products of that brand.
  const labelsPage = await open({ viewport: { width: 1600, height: 900 } }, "#/supplements");
  const zinc = () => item(labelsPage, "Ingredients on labels", "Zinc").locator(".count").innerText();
  const inAll = Number((await zinc()).replaceAll(",", ""));
  await item(labelsPage, "Brand", "NOW").click();
  await settled(labelsPage);
  check(Number((await zinc()).replaceAll(",", "")) < inAll, "zinc counts the products of every brand although one is chosen");
  await labelsPage.context().close();
  console.log("narrowing: own list, other options, search, tree, products of a brand");
}

// Every heading that sorts: the first click upwards, the second downwards, the third the usual order; empty cells always last.
const TO_BASE = { "mg/100 g": 1, "mg/g": 100, "g/kg": 100, mg: 1, "Gram(s)": 1000, g: 1000, mcg: 1e-3, ug: 1e-3 };
const SPECIAL = new Set(["basis", "limit", "range"]); // sorted by something else than the text in the cell
async function checkSorting() {
  const places = {
    "#/food": 1, "#/food/1648": 1, "#/ingredient/362": 4, "#/supplements": 1, "#/cosmetics": 1, "#/allergens": 1, "#/sources": 3,
  };
  let checkedColumns = 0;
  for (const [address, tableCount] of Object.entries(places)) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, address);
    await page.waitForTimeout(1500); // the packaged foods come later
    const tables = page.locator(`${MAIN} .scroll:has(th .sort)`);
    check(await tables.count() >= tableCount, `${address}: ${await tables.count()} tables can be sorted, expected ${tableCount}`);
    for (let place = 0; place < await tables.count(); place += 1) {
      const table = tables.nth(place);
      if (!await table.isVisible())
        continue; // folded away
      const read = (column) => table.locator("tbody tr").evaluateAll((rows, index) => rows.map(({ cells }) => {
        const cell = cells[index];
        const own = cell.querySelector(":scope > div") && !cell.classList.contains("reference") ? cell.querySelector(":scope > div").firstChild
          : cell.matches(".number:has(> .note)") ? cell.firstChild : cell; // "36", and below it "6 of zero"
        return { text: own.textContent.replace("⚠", "").trim(), isNumber: cell.classList.contains("number"), next: cells[index + 1]?.textContent.trim(), unit: [...cells].find((entry) => entry.classList.contains("unit"))?.textContent.trim() };
      }), column);
      const usual = await table.locator("tbody").innerText();
      const headings = await table.locator("th").evaluateAll((cells) => cells.map((cell) => cell.querySelector(".sort")?.dataset.key ?? null));
      for (const [column, key] of headings.entries()) {
        if (key === null)
          continue;
        const heading = table.locator("th").nth(column);
        const name = `${address}, table ${place + 1}, ${key}`;
        for (const direction of ["ascending", "descending"]) {
          const started = Date.now();
          await heading.locator(".sort").click();
          await page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));
          const seconds = (Date.now() - started) / 1000;
          check(seconds < 6, `${name} ${direction}: takes ${seconds} s`);
          check(await heading.getAttribute("aria-sort") === direction, `${name}: the heading does not say ${direction}`);
          const cells = await read(column);
          const isAmount = ["sort amount", "sort median", "sort dose"].includes(key);
          const valueOf = ({ text: own, isNumber, next, unit }) => {
            const text = key === "sort median" && own === "" ? next : own; // only a range: its lower end takes the place of the median
            if (text === "" || text === "Related entry only")
              return null;
            if (!isNumber)
              return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
            const amount = Number(text.replaceAll(",", "").match(/^[\d.]+/)?.[0]);
            if (!isAmount)
              return amount;
            const ownUnit = key === "sort amount" ? text.replace(/^[\d.,–]+ /, "").replace(/(unit|Fresh or dry).*$/i, "").trim() : key === "sort dose" ? next : unit;
            return TO_BASE[ownUnit] ? amount * TO_BASE[ownUnit] : undefined; // undefined: another kind of unit
          };
          const values = cells.map(valueOf);
          const firstEmpty = values.indexOf(null);
          check(firstEmpty === -1 || values.slice(firstEmpty).every((value) => value === null), `${name} ${direction}: an empty cell is not at the end`);
          if (SPECIAL.has(key.replace("sort ", "")) || key === "sort source" || key === "sort unit")
            continue;
          const known = values.filter((value) => value !== null && value !== undefined);
          const wrong = known.findIndex((value, index) => index > 0 && value !== known[index - 1]
            && (value > known[index - 1]) !== (direction === "ascending")
            && !(typeof value === "number" && Math.abs(value - known[index - 1]) <= Math.abs(value) * 1e-3));
          check(wrong === -1, `${name} ${direction}: ${known[wrong - 1]} stands before ${known[wrong]}`);
        }
        await heading.locator(".sort").click();
        await page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));
        check(await table.locator("tbody").innerText() === usual, `${name}: the third click does not bring the usual order back`);
        checkedColumns += 1;
      }
    }
    await page.context().close();
  }
  // Everything found is sorted, not only the rows shown; the keyboard works and keeps its place; a filter keeps the order.
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/cosmetics");
  const heading = page.locator(`${MAIN} [data-key="sort name"]`);
  const first = () => page.locator(`${MAIN} tbody .text-button`).first().innerText();
  await heading.focus();
  for (const step of ["ascending", "descending"]) {
    await page.keyboard.press("Enter");
    await settled(page);
    check(await heading.evaluate((node) => node === document.activeElement), `sorting ${step} by keyboard loses the focus`);
  }
  check((await first()).startsWith("ZYMO"), `the last of all INCI names is not on top, but ${await first()}`);
  await item(page, "Function", "perfuming").click();
  await settled(page);
  check(/^[X-Z]/.test(await first()), `a filter forgets the order: ${await first()}`);
  await page.context().close();
  console.log(`sorting: ${checkedColumns} columns, up, down and back`);
}

// Lists by name: a letter jumps to its names, and scrolling reaches the last row of every list that starts with the first rows only.
async function checkNameOrder() {
  const number = (text) => Number(text.replaceAll(",", ""));
  const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const LETTERED = { food: ["Compounds"], ingredient: ["Ingredients"], supplements: ["Ingredients on labels", "Brand"], claims: ["Claim about"], cosmetics: [null], allergens: [] };
  let lettered = 0;
  for (const [name, titles] of Object.entries(LETTERED)) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, `#/${name}`);
    // Every list and bar chart of the page is sorted by name at the start or has the button for it.
    for (const panel of await page.locator(`${MAIN} section.filter:has(.list, .bars)`).all()) {
      const title = await panel.getAttribute("aria-label");
      const labels = () => panel.locator(":is(.list, .bars) [data-key]:not(.expander, .other-options)").evaluateAll((nodes) =>
        nodes.filter((node) => !parseFloat(node.style.paddingLeft)).map((node) => node.querySelector(".label").textContent.replace("⚠", "").trim()));
      const isSorted = (found) => found.every((label, place) => place === 0 || found[place - 1].localeCompare(label, "en") <= 0);
      const atStart = await labels();
      const button = panel.locator(".by-name");
      check(isSorted(atStart) || await button.count() === 1, `${name}: "${title}" cannot be sorted by name`);
      if (await button.count() === 0 || titles.includes(title))
        continue;
      await button.click();
      const byName = await labels();
      check(isSorted(byName) && byName.length === atStart.length, `${name}: "${title}" is not sorted by name: ${byName.slice(0, 4).join(", ")}`);
      await button.click();
      check((await labels()).join() === atStart.join(), `${name}: "${title}" does not get its usual order back`);
    }
    for (const title of titles) {
      const panel = title === null ? page.locator(`${MAIN} section.filter:has(.text-button)`) : page.locator(list(title));
      const scroller = panel.locator(title === null ? ".scroll" : ".list");
      const names = () => scroller.evaluate((node) => [...node.querySelectorAll(".label, .text-button")].map((entry) => entry.textContent.replace("⚠", "").trim()));
      const detail = () => panel.locator("h2 .note").innerText();
      const toEnd = async () => { await scroller.evaluate((node) => { node.scrollTop = node.scrollHeight; }); await settled(page); };
      const usual = await names();
      const total = number((await detail()).match(/of ([\d,]+)$/)[1]);
      await toEnd();
      const grown = await names();
      check(grown.length > usual.length && usual.every((label, place) => grown[place] === label), `${name}, ${title}: scrolling brings no further rows: ${grown.length}`);
      const started = Date.now();
      await panel.locator(".by-name").click();
      await settled(page);
      check(Date.now() - started < 3000, `${name}, ${title}: sorting by name takes ${Date.now() - started} ms`);
      check((await names()).length === usual.length && await scroller.evaluate((node) => node.scrollTop) === 0, `${name}, ${title}: the list by name does not start at its top`);
      const counts = new Map(await panel.locator(".letters button").evaluateAll((nodes) =>
        nodes.map((node) => [node.dataset.letter, Number(node.title.split(": ").at(-1).replaceAll(",", ""))])));
      check([...counts.values()].reduce((sum, count) => sum + count) === total, `${name}, ${title}: the letters do not add up to ${total}`);
      for (const [letter, count] of counts) {
        const button = panel.locator(`.letters [data-letter="${letter}"]`);
        check(await button.isDisabled() === (count === 0), `${name}, ${title}: the letter ${letter} with ${count} names is ${count ? "off" : "on"}`);
        if (count === 0)
          continue;
        await button.click();
        await settled(page);
        // A name may begin with signs that are passed over, but plain words have to begin with the letter and stand in order.
        const own = (await names()).slice(0, count).map(plain);
        check(own.every((label) => (letter === "~" ? !/^[a-z]/.test(label) : label.includes(letter))), `${name}, ${title}: under ${letter} stands ${own[0]}`);
        const sure = own.filter((label) => /^[a-z]{2}[a-z ]*$/.test(label));
        check(sure.every((label, place) => label.startsWith(letter) && (place === 0 || sure[place - 1] <= label)), `${name}, ${title}: the names under ${letter} are out of order`);
      }
      // From here the last row of all has to be in reach.
      const letters = [...counts.keys()];
      const fromHere = (place) => letters.slice(place).reduce((sum, letter) => sum + counts.get(letter), 0);
      const place = letters.findIndex((letter, at) => counts.get(letter) && fromHere(at) < 3000);
      await panel.locator(`.letters [data-letter="${letters[place]}"]`).click();
      await settled(page);
      check((await detail()).endsWith(`, from ${letters[place].toUpperCase()}`), `${name}, ${title}: the title does not say where the list starts: ${await detail()}`);
      for (let step = 0; step < 12 && (await names()).length < fromHere(place); step += 1)
        await toEnd();
      check((await names()).length === fromHere(place), `${name}, ${title}: from ${letters[place]} on ${(await names()).length} of ${fromHere(place)} names can be reached`);
      await panel.locator(".by-name").click();
      await settled(page);
      check((await names()).join() === usual.join(), `${name}, ${title}: the usual order does not come back`);
      lettered += 1;
    }
    await page.context().close();
  }
  // L-Lysine stands under lysine; a filter keeps the order but not the letter; the claims themselves can be scrolled to the last one.
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  const panel = page.locator(list("Ingredients"));
  const toEnd = async (scroller) => { await scroller.evaluate((node) => { node.scrollTop = node.scrollHeight; }); await settled(page); };
  await panel.locator(".by-name").click();
  await settled(page);
  await panel.locator('.letters [data-letter="l"]').click();
  await settled(page);
  for (let step = 0; step < 4 && await item(page, "Ingredients", "L-Lysine").count() === 0; step += 1)
    await toEnd(panel.locator(".list"));
  await item(page, "Ingredients", "L-Lysine").click();
  await settled(page);
  check(await page.locator(`${MAIN} .card h1`).innerText() === "L-Lysine", "a name picked in the list by name does not open");
  await item(page, "Ingredients", "L-Lysine").click();
  await settled(page);
  await page.locator(`${MAIN} [data-key="allergens"]`).click();
  await settled(page);
  check(await panel.locator(".by-name").getAttribute("aria-pressed") === "true" && await panel.locator('.letters [aria-pressed="true"]').count() === 0,
    "a filter forgets the order by name or keeps the letter");
  await page.goto(`${url}#/claims`);
  await page.locator(`${MAIN} .claim`).first().waitFor();
  await settled(page);
  const claims = page.locator(`${MAIN} .claim-list`);
  const all = number((await page.locator(`${MAIN} .tall h2 .note >> nth=-1`).innerText()).match(/of ([\d,]+)$/)[1]);
  for (let step = 0; step < 12 && await claims.locator(".claim").count() < all; step += 1)
    await toEnd(claims);
  check(await claims.locator(".claim").count() === all, `${await claims.locator(".claim").count()} of ${all} claims can be reached`);
  await page.context().close();
  console.log(`names: ${lettered} long lists by letter and to their last row`);
}

// Energy is no substance: it is in no list and no number of compounds, but its records stay on the page of a food. Calories and the headings
// of a label are no ingredients of a supplement.
async function checkLeftOut() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  const search = async (label, text) => { await page.locator(`${MAIN} input[aria-label="${label}"]`).fill(text); await settled(page); };
  const labels = (title) => page.locator(`${list(title)} .list .label`).allInnerTexts();
  const total = async (title) => Number((await page.locator(`${list(title)} h2 .note`).innerText()).match(/([\d,]+)$/)[1].replaceAll(",", ""));
  const substances = await total("Ingredients");
  await search("Name or synonym", "energy");
  check(!(await labels("Ingredients")).includes("Energy"), "Energy is among the ingredients");
  await page.goto(`${url}#/start`);
  await settled(page);
  check((await page.locator(MAIN).innerText()).includes(`${substances.toLocaleString("en")} substances`), "the start page gives another number of substances than the list");
  await page.goto(`${url}#/ingredient/7255`);
  await settled(page);
  check(await page.locator(`${MAIN} .card h1`).innerText() === "Energy" && await page.getByText("not an ingredient").count() === 1, "the page of Energy does not open or does not say what it is");

  await page.goto(`${url}#/supplements`);
  await settled(page);
  const first = (await labels("Ingredients on labels"))[0];
  check(!/calor/i.test(first), `the supplements begin with ${first}`);
  for (const [text, left] of [["calories", "Calories"], ["typical amino acid", "Typical Amino Acid Profile"], ["europe", "Europe"], ["orac", "ORAC"]]) {
    await search("Ingredient", text);
    check(!(await labels("Ingredients on labels")).includes(left), `${left} is among the ingredients on labels`);
  }

  await page.goto(`${url}#/food/1106`);
  await settled(page);
  const inTable = page.locator(`${MAIN} #measurements tr`, { has: page.locator('td:first-child:text-is("Energy")') });
  await page.locator(`${MAIN} #measurements`).getByRole("button", { name: "Amount" }).click();
  await settled(page);
  const hasEnergy = await inTable.count();
  check(hasEnergy > 0 && await inTable.locator('a[href^="#/ingredient"]').count() === 0, `energy is not in the records of a food, or it is a link: ${hasEnergy}`);
  check(!(await labels("Compounds")).includes("Energy"), "Energy is among the compounds of a food");
  const compounds = Number((await page.locator(`${MAIN} .tile >> nth=1 >> strong`).innerText()).replaceAll(",", ""));
  check(compounds === await total("Compounds"), `the tile says ${compounds} compounds, the list ${await total("Compounds")}`);
  await page.context().close();
  console.log("left out: energy, calories, headings, places and measured values");
}

// A fatty acid has a name that says what it is, and is found by this name and by the code of the source.
async function checkFattyAcids() {
  const NAME = "Fatty acid 18:1 (isomers not distinguished)";
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  for (const text of ["18:1 undifferentiated", "fatty acid 18:1", "18:1 isomers"]) {
    await page.locator(`${MAIN} input[aria-label="Name or synonym"]`).fill(text);
    await settled(page);
    check(await item(page, "Ingredients", NAME).count() === 1, `"${text}" does not find ${NAME}`);
  }
  await item(page, "Ingredients", NAME).click();
  await settled(page);
  const card = await page.locator(`${MAIN} .card`).innerText();
  check(card.includes("18:1 means 18 carbon atoms and 1 double bond.") && card.includes("18:1 undifferentiated"), `the card does not explain the code: ${card.slice(0, 200)}`);
  await page.goto(`${url}#/food`);
  await settled(page);
  await page.locator(`${MAIN} #compounds .by-name`).click();
  await settled(page);
  await page.locator(`${MAIN} #compounds [data-letter="f"]`).click();
  await settled(page);
  const names = await page.locator(`${MAIN} #compounds .list .label`).allInnerTexts();
  check(names.some((name) => name.includes(NAME)), "the fatty acids are not under F");
  await page.locator(`${MAIN} #compounds .by-name`).click();
  for (const text of ["undifferentiated", "18:1"]) {
    await page.locator(`${MAIN} #compounds input[type="search"]`).fill(text);
    await settled(page);
    const found = await page.locator(`${MAIN} #compounds .list .label`).allInnerTexts();
    check(found.some((name) => name.includes(NAME)) && !found.some((name) => /^\W*C?\d+:\d/.test(name)), `compounds for "${text}": ${found.slice(0, 5).join("; ")}`);
  }
  await page.context().close();
  console.log("fatty acids: readable names, found by the old ones too");
}

// Every named substance has a search in PubMed; a cosmetic ingredient only if it is that substance. No list of papers is left.
async function checkPubmed() {
  const term = async (page) => {
    const search = page.locator(MAIN).getByRole("link", { name: "Search PubMed" });
    return await search.count() ? new URL(await search.first().getAttribute("href")).searchParams.get("term") : null;
  };
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient/362");
  check(await term(page) === '"Zinc"', `zinc is searched as ${await term(page)}`);
  await page.locator(`${MAIN} input[aria-label="Name or synonym"]`).fill("caffeine");
  await settled(page);
  check((await term(page)).startsWith('"Caffeine"'), `caffeine is searched as ${await term(page)}`);
  check(!await page.getByText("Publications", { exact: true }).count(), "a page or a list of publications is left");
  await page.goto(`${url}#/cosmetics`);
  await settled(page);
  for (const [name, isSearched] of [["NONADECANE", true], ["METHYLPARABEN", false], ["AMMI MAJUS EXTRACT", false]]) {
    await showAll(page);
    await page.locator(`${MAIN} input[aria-label^="INCI name"]`).fill(name);
    await settled(page);
    await page.locator(`${MAIN} .text-button:has(:text-is("${name}"))`).click();
    await settled(page);
    check((await term(page) !== null) === isSearched, `${name}: searched in PubMed as ${await term(page)}`);
  }
  await page.context().close();
  console.log("PubMed: a search on the card of a substance, no papers of our own");
}

async function checkContains() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/food");
  const foods = () => page.locator(`${list("Food")} .choice .label`).allTextContents();
  const tile = async (label) => Number((await page.locator(`${MAIN} .tile`, { hasText: label }).first().locator("strong").innerText()).replaceAll(",", ""));
  await item(page, "Compounds", "Cholesterol").click();
  await settled(page);
  const kind = async (key) => { await page.locator(`${MAIN} [data-status="${key}"]`).click(); await settled(page); };
  const withCholesterol = await foods();
  check(withCholesterol.includes("Milk (Cow)"), "milk contains cholesterol");
  for (const food of ["Agar", "Agave", "Alaska blueberry"])
    check(!withCholesterol.includes(food), `${food} has no measured cholesterol, but is listed`);
  check(withCholesterol.length === await tile("Food"), "the food list and the number of foods differ");
  const amounts = await page.locator(`${MAIN} #measurements td.number.unit`).allTextContents();
  check(amounts.length > 0 && amounts.every((amount) => Number.parseFloat(amount.replaceAll(",", "").split("–").at(-1)) > 0), "a record without a measured amount above zero is shown at first");
  await kind("estimated");
  const withEstimates = await foods();
  check(withEstimates.includes("Alaska blueberry") && withEstimates.length > withCholesterol.length, "estimates do not appear when they are switched on");
  check(!withEstimates.includes("Agave"), "an estimate outweighs a measured zero");
  await kind("estimated");
  await kind("quantified");
  check(await tile("Food") === 0 && await page.locator("#notice").isVisible(), "with every kind switched off something is shown, or nothing says why it is empty");
  await kind("zero");
  const measuredZero = await foods();
  check(measuredZero.includes("Agar") && measuredZero.includes("Agave"), "agar and agave are not among the foods measured as zero");
  await showAll(page);
  await settled(page);
  // The other way round: the compound list of such a food leaves cholesterol out as well.
  for (const [food, isExpected] of [["Agar", false], ["Milk (Cow)", true]]) {
    await showAll(page);
    await settled(page);
    await item(page, "Food", food).click();
    await page.locator(`${list("Compounds")} input`).fill("cholesterol");
    await settled(page);
    check(await item(page, "Compounds", "Cholesterol").count() === Number(isExpected), `cholesterol in the compounds of ${food}: expected ${isExpected}`);
  }
  // A food and a compound without any measured amount: the page says so and offers the rest.
  await showAll(page);
  await page.locator(`${list("Food")} input`).fill("alaska blueberry");
  await settled(page);
  const isMeasured = await item(page, "Food", "Alaska blueberry").count();
  if (!isMeasured)
    await page.locator(`${list("Food")} .list button`, { hasText: "Include estimates" }).click();
  await settled(page);
  check(await item(page, "Food", "Alaska blueberry").count() === 1, "a food without measured amounts cannot be found");
  console.log(`cholesterol: measured in ${withCholesterol.length} foods, ${withEstimates.length} with estimates, a zero in ${measuredZero.length}`);
  await page.context().close();
}

// Doubtful records, and those with neither a source nor an amount above zero, are hidden at first; one switch brings them back, each with its reason.
async function checkDoubtful() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/food");
  const cells = () => page.locator(`${MAIN} #measurements td.reference`).allTextContents();
  // The last value: whether other records of the compound are listed at first.
  for (const [food, compound, reason, isListed = false] of [
    ["Asparagus", "D-Fructose", "Doubtful: The unit cannot be right", true], ["Milk (Cow)", "alpha-Solanine", "Doubtful: FooDB added this compound"],
    ["Common grape", "Geraniol", "Doubtful: Reported for the essential oil"], ["Cucumber", "Manganese", "Doubtful:", true],
    ["Broad bean", "Cholesterol", "Doubtful: Far more cholesterol"], ["Sunflower", "Cholesterol", "Doubtful: Far more cholesterol"],
    ["Grape wine", "Cholesterol", "Doubtful: The number equals the alcohol"], ["Pikeperch", "Lactose", "Doubtful: Raw fish"],
    ["Green bell pepper", "Capsaicin", "Doubtful: Dr. Duke's entry"], ["Beer", "Uridine", "Doubtful: The unit", true], ["Yellow wax bean", "Serotonin", "Doubtful: FooDB names no source for this record"],
  ]) {
    await showAll(page);
    await settled(page);
    await page.locator(`${list("Food")} input`).fill(food);
    await settled(page);
    await item(page, "Food", food).click();
    await settled(page);
    const shownFirst = await cells();
    check(shownFirst.length > 0 && !shownFirst.some((text) => text.includes("Doubtful:")), `${food}: a doubtful record is shown at first`);
    await page.locator(`${list("Compounds")} input`).fill(compound);
    await settled(page);
    const isListedFirst = await item(page, "Compounds", compound).count() > 0;
    check(isListedFirst === isListed, `${food}: ${compound} is ${isListedFirst ? "" : "not "}listed at first`);
    await page.locator(`${MAIN} [data-status="doubtful"]`).click();
    await settled(page);
    await item(page, "Compounds", compound).click();
    await settled(page);
    check((await cells()).some((text) => text.includes(reason)), `${food}, ${compound}: "${reason}" does not appear with the switch on`);
  }
  // Records without an amount: they are not among the detected ones, and appear with their reason among the doubtful.
  for (const [food, compound, reason] of [
    ["Papaya", "Octacosane", "Doubtful: Reported for the oil pressed"], ["Spearmint", "Linalyl acetate", "Doubtful: Reported for the essential oil"],
    ["Macadamia nut", "Dhurrin", "Doubtful: Reported for another part"], ["Scarlet bean", "Licoisoflavone A", "Doubtful:"],
    ["Corn", "sitosteryl-18:1", "Doubtful: FooDB names no source for this record"],
  ]) {
    await showAll(page);
    await settled(page);
    await page.locator(`${list("Food")} input`).fill(food);
    await settled(page);
    await item(page, "Food", food).click();
    await settled(page);
    await page.locator(`${MAIN} [data-status="detected"]`).click();
    await settled(page);
    await page.locator(`${list("Compounds")} input`).fill(compound);
    await settled(page);
    check(await item(page, "Compounds", compound).count() === 0, `${food}: ${compound} is listed as detected, although its record is doubtful`);
    await page.locator(`${MAIN} [data-status="doubtful"]`).click();
    await settled(page);
    await item(page, "Compounds", compound).click();
    await settled(page);
    check((await cells()).some((text) => text.includes(reason)), `${food}, ${compound}: "${reason}" does not appear with the switch on`);
  }
  // An amount without an original source is shown at first, and says that it is FooDB's own.
  await showAll(page);
  await settled(page);
  await page.locator(`${list("Food")} input`).fill("Cucumber");
  await settled(page);
  await item(page, "Food", "Cucumber").click();
  await settled(page);
  await page.locator(`${list("Compounds")} input`).fill("Gallic acid");
  await settled(page);
  await item(page, "Compounds", "Gallic acid").click();
  await settled(page);
  check((await cells()).some((text) => text === "FooDB (names no original source)"), "Cucumber, Gallic acid: the amount is not shown at first with FooDB as its source");
  console.log("doubtful records: hidden at first, shown with their reason on request");
  await page.context().close();
}

// Every amount says where it comes from.
async function checkSources() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/food");
  const cell = `${MAIN} #measurements td.reference`;
  const expected = [
    ["Milk (Cow)", null, "https://pubmed.ncbi.nlm.nih.gov/"], ["Roman camomile", null, "https://phytochem.nal.usda.gov/"],
  ];
  for (const [food, compound, source] of expected) {
    await showAll(page);
    await settled(page);
    await page.locator(`${list("Food")} input`).fill(food);
    await settled(page);
    await item(page, "Food", food).click();
    if (compound) {
      await page.locator(`${list("Compounds")} input`).fill(compound);
      await settled(page);
      await item(page, "Compounds", compound).click();
    }
    await settled(page);
    const cells = await page.locator(cell).evaluateAll((all) => all.map((entry) => entry.innerHTML));
    check(cells.length > 0 && cells.every(Boolean), `${food}: an amount without a word about its source`);
    check(cells.some((html) => html.includes(source)), `${food}: "${source}" is not among the sources`);
  }
  await page.goto(`${url}#/ingredient`);
  await settled(page);
  await page.locator("#ingredient-foods td.reference").first().waitFor();
  const onCard = await page.locator("#ingredient-foods td.reference").allTextContents();
  check(onCard.length > 0 && onCard.every(Boolean), "ingredient card: an amount without a word about its source");
  console.log("every amount shows its source");
  await page.context().close();
}

async function checkIngredientCard() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  const rows = () => page.locator("#ingredient-foods tbody tr").count();
  await page.locator(`${MAIN} input[aria-label="Name or synonym"]`).fill("cholesterol");
  await settled(page);
  const statuses = () => page.locator("#ingredient-foods .basis").allTextContents();
  check(await rows() > 0 && (await statuses()).every((text) => text === "Quantified"), "the card of cholesterol shows more than measured amounts");
  await page.locator("#ingredient-foods button.chip").click();
  await settled(page);
  const others = (await page.locator("#ingredient-foods tbody tr").allInnerTexts()).join("|");
  for (const [food, reason] of [["Grape wine", "equals the alcohol content"], ["Sunflower", "Far more cholesterol"], ["Alaska blueberry", "Estimated"]])
    check(others.includes(food) && others.includes(reason), `the card of cholesterol does not show ${food} (${reason}) on request`);
  // An ingredient that was never measured in a food.
  await page.goto(`${url}#/food`);
  await settled(page);
  await page.locator(`${MAIN} [data-status="quantified"]`).click();
  await settled(page);
  await page.locator(`${MAIN} [data-status="estimated"]`).click();
  await settled(page);
  const address = await page.locator("#measurements tbody a").evaluateAll((links) => links.map((entry) => entry.getAttribute("href")));
  let isFound = false;
  for (const target of [...new Set(address)].slice(0, 40)) {
    await page.goto(url + target);
    await settled(page);
    if (await rows())
      continue;
    isFound = true;
    await page.locator("#ingredient-foods button.chip").click();
    await settled(page);
    check(await rows() > 0 && !(await statuses()).includes("Quantified"), `${target}: the estimates do not appear when they are asked for`);
    break;
  }
  check(isFound, "no ingredient without a measured amount found to test");
  console.log("ingredient card: measured amounts first, the rest on request");
  await page.context().close();
}

// The item picked in the main list and the other filters: whichever came later wins, and nothing is shown as picked if it is not.
async function checkPickedItem() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  const search = page.locator(`${MAIN} input[aria-label="Name or synonym"]`);
  const card = () => page.locator(`${MAIN} .card h1`).innerText();
  const expectPicked = async (names, onCard, step) => {
    await settled(page);
    const now = await chosen(page, "Ingredients");
    check(now.join() === names.join() && await card() === onCard, `${step}: picked "${now.join()}", card "${await card()}"`);
  };
  const first = await card();
  await expectPicked([], first, "at the start");
  await item(page, "Ingredients", "Riboflavine").click();
  await expectPicked(["Riboflavine"], "Riboflavine", "a pick");
  check(page.url().includes("#/ingredient/"), "a picked ingredient is not in the address");
  await item(page, "Ingredients", "Riboflavine").click();
  await expectPicked([], first, "a second click");
  await item(page, "Ingredients", "Riboflavine").click();
  await settled(page);
  await search.fill("caffeine");
  await expectPicked([], "Caffeine", "a search that excludes the pick");
  check(page.url().endsWith("#/ingredient"), "an ingredient that is no longer picked is still in the address");
  await item(page, "Ingredients", "Caffeine").click();
  await settled(page);
  const address = new URL(page.url()).hash;
  await search.fill("riboflavin");
  await settled(page);
  await page.evaluate((hash) => { location.hash = hash; }, address);
  await expectPicked(["Caffeine"], "Caffeine", "a link to an ingredient that the search excludes");
  check(await search.inputValue() === "", "the search stays although the link won over it");
  console.log("picked ingredient: picked, released, excluded, linked");
  await page.context().close();
}

// After a pick the list stays in sight with the picked row at its place; on a narrow screen a button leads back to this row.
async function checkListStays() {
  const LISTS = { cosmetics: [".text-button", ".scroll"], ingredient: [`section[aria-label="Ingredients"] .choice`, ".list"],
    supplements: [`section[aria-label="Ingredients on labels"] .choice`, ".list"], allergens: [".bar", null] };
  for (const [size, width] of [["wide", 1400], ["medium", 1050], ["narrow", 390]])
    for (const [name, [rows, scrollerOf]] of Object.entries(LISTS)) {
      const page = await open({ viewport: { width, height: 850 } }, `#/${name}`);
      const row = page.locator(`${MAIN} ${rows}`);
      const count = await row.count();
      const place = name === "allergens" ? 4 : 60; // far enough to be reached only by scrolling
      const target = row.nth(place);
      const key = await target.getAttribute("data-key");
      const picked = page.locator(`${MAIN} ${rows}[data-key="${key}"]`);
      await target.evaluate((node) => node.scrollIntoView({ block: "center" }));
      const topInList = () => picked.evaluate((node, scroller) => node.getBoundingClientRect().top
        - (scroller ? node.closest(scroller).getBoundingClientRect().top : 0), scrollerOf);
      const before = await topInList();
      await target.click();
      await settled(page);
      check(await row.count() === count && await picked.getAttribute("aria-pressed") === "true", `${size} ${name}: a pick shortens the list, or the row is not marked`);
      if (scrollerOf)
        check(Math.abs(await topInList() - before) < 3, `${size} ${name}: the picked row moved by ${await topInList() - before} px in its list`);
      const inSight = (node) => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth; };
      const heading = page.locator(`${MAIN} .sheet h1`).first();
      check(await heading.evaluate(inSight), `${size} ${name}: the data sheet is not in sight after a pick`);
      const back = page.locator(`${MAIN} .back-to-list`);
      check(await back.isVisible() === (size === "narrow"), `${size} ${name}: the button back to the list is ${size === "narrow" ? "missing" : "there"}`);
      if (size === "narrow") {
        check(await back.evaluate(inSight), `${name}: the button back to the list is out of sight`);
        await back.click();
        await page.waitForTimeout(300);
      }
      check(await picked.evaluate(inSight), `${size} ${name}: the picked row is out of sight`);
      if (name === "cosmetics" && size === "wide") {
        await page.getByRole("button", { name: "Close" }).click();
        await settled(page);
        check(await page.locator(`${MAIN} .sheet`).isHidden() && await picked.evaluate(inSight) && await page.locator(`${MAIN} th`).nth(5).isVisible(), "cosmetics: closing the sheet does not bring the whole list back");
      }
      await page.context().close();
    }
  console.log("lists: stay beside the data sheet, and a way back on a narrow screen");
}

// The values on a data sheet have room for words at every width of the window; the picture beside them must not press them together.
async function checkRoomOnSheets() {
  const LEAST = 150;
  for (const width of [1010, 1024, 1100, 1200, 1300, 1400, 800, 390])
    for (const [address, rows] of [["#/ingredient/362", null], ["#/supplements", `section[aria-label="Ingredients on labels"] .choice`], ["#/cosmetics", ".text-button"], ["#/allergens", ".bar"]]) {
      const page = await open({ viewport: { width, height: 850 } }, address);
      if (rows) {
        await page.locator(`${MAIN} ${rows}`).nth(3).click();
        await settled(page);
      }
      const widths = await page.locator(`${MAIN} .identity dd:visible`).evaluateAll((values) => values.map((value) => value.clientWidth));
      check(widths.length > 0 && Math.min(...widths) >= LEAST, `${width} ${address}: a value on the data sheet has only ${Math.min(...widths)} px`);
      await page.context().close();
    }
  console.log("data sheets: room for the values at every width");
}

// The warning sign says why it stands there: by the entry of the ingredient itself, by its substance, or only by a shared CAS number.
async function checkAllergenReasons() {
  const page = await open({}, "#/cosmetics");
  const cases = [["GERANIAL", /Its entry in Annex III/], ["LAURUS NOBILIS OIL", /^It is Laurus Nobilis Leaf Oil/], ["ROSE KETONE-4", /one of the substances meant by Rose Ketones/],
    ["ROSA CANINA FRUIT", /Only through a CAS number shared with Rose Flower Oil\/Extract/], ["LEMONGRASS OIL", /^Named as a fragrance allergen in Annex III/], ["GLYCERIN", null]];
  for (const [name, reason] of cases) {
    await page.locator(`${MAIN} input[type="search"]`).first().fill(name);
    await settled(page);
    await page.getByRole("button", { name, exact: true }).first().click();
    await settled(page);
    const said = page.locator(`${MAIN} .identity dt`, { hasText: "Fragrance allergen" }).locator("xpath=following-sibling::dd[1]");
    check(reason ? await said.count() === 1 && reason.test(await said.innerText()) : await said.count() === 0, `${name}: the reason of the allergen mark is not the expected one`);
    await page.locator(`${MAIN} .close`).click();
    await settled(page);
  }
  await page.goto(`${url}#/allergens`);
  await settled(page);
  const named = await page.locator(`${MAIN} section[aria-label="Fragrance allergens in cosmetics"] .choice`).allTextContents();
  for (const name of ["Citral", "Lavandula Oil/Extract", "Rose Ketones", "Eugenia Caryophyllus Oil"])
    check(named.some((text) => text.trim() === name), `allergens: ${name} is missing`);
  await page.context().close();
  console.log(`allergens: the reason of the mark, ${named.length} fragrance allergens`);
}

// A chosen subject lists its claims in short lines: the same claims as the cards, and a click brings the card into sight.
async function checkClaimIndex() {
  for (const width of [1400, 390]) {
    const page = await open({ viewport: { width, height: 850 } }, "#/claims");
    const index = page.locator(`${MAIN} .claim-index`);
    check(await index.isHidden(), `${width} claims: the short list is there before a subject is chosen`);
    await page.locator(`${MAIN} section[aria-label="Claim about"] .choice`, { hasText: "Vitamin C" }).first().click();
    await settled(page);
    const codesOf = (selector, name) => page.locator(`${MAIN} ${selector}`).evaluateAll((nodes, key) => nodes.map((node) => node.dataset[key]), name);
    const same = async (when) => {
      const lines = await codesOf(".claim-line", "key");
      check(lines.length > 0 && lines.join() === (await codesOf(".claim", "claim")).join(), `${width} claims: the short list and the claims differ ${when}`);
      return lines;
    };
    const codes = await same("after a pick");
    const inSight = (node) => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.top < innerHeight - 40; };
    for (const code of [codes.at(-1), codes[0], codes[Math.floor(codes.length / 2)]]) {
      const line = index.locator(`[data-key="${code}"]`);
      await line.click();
      await page.waitForTimeout(200);
      const isShown = await page.locator(`${MAIN} .claim[data-claim="${code}"] h3`).evaluate((node) => {
        const box = node.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + 5, box.top + box.height / 2);
        return node === top || node.contains(top);
      });
      check(isShown, `${width} claims: ${code} is out of sight or covered after a click on its line`);
      check(await index.locator("[aria-current='true']").count() === 1 && await line.getAttribute("aria-current") === "true", `${width} claims: the line of ${code} is not marked`);
      const back = page.locator(`${MAIN} .back-to-list`);
      check(await back.isVisible() === (width === 390), `${width} claims: the button back to the list`);
      if (width === 390) {
        check(await back.evaluate(inSight), "claims: the button back to the list is out of sight");
        await back.click();
        await page.waitForTimeout(200);
      }
      check(await line.evaluate(inSight), `${width} claims: the line of ${code} is out of sight`);
    }
    await page.locator(`${MAIN} section[aria-label="Status"] .choice`, { hasText: "Not authorised" }).click();
    await settled(page);
    check((await same("with a second filter")).length < codes.length, `${width} claims: the short list does not follow the other filters`);
    await page.context().close();
  }
  console.log("health claims: a short list leads to the claims of a subject");
}

// A substance that is only related to the cosmetic ingredient is not shown as the ingredient, but can be opened.
async function checkRelatedSubstances() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/cosmetics");
  for (const [name, substance, isSame] of [["NONADECANE", "Nonadecane", true], ["METHYLPARABEN", "4-Hydroxybenzoic acid", false]]) {
    await page.locator(`${MAIN} input[aria-label^="INCI name"]`).fill(name);
    await settled(page);
    const row = page.locator(`${MAIN} tbody tr`, { has: page.locator(`button:has(:text-is("${name}"))`) });
    const target = row.getByRole("link", { name: substance, exact: true });
    check(await target.count() === Number(isSame), `${name}: ${substance} is ${isSame ? "not shown" : "shown as the same substance"}`);
    if (isSame)
      continue;
    await row.locator("button").click();
    await settled(page);
    const detail = page.locator(`${MAIN} section[aria-live]`);
    await detail.locator("summary", { hasText: "Related entry only" }).click();
    await detail.getByRole("link", { name: substance, exact: true }).click();
    await settled(page);
    const section = page.locator(`${MAIN} section`, { has: page.locator('h2:text("EU cosmetic ingredients")') }).last();
    check(!await section.getByText(name, { exact: true }).isVisible(), `${substance}: ${name} is shown as this substance`);
    await section.locator("summary").click();
    check(await section.getByText(name, { exact: true }).isVisible(), `${substance}: ${name} does not appear on request`);
  }
  console.log("related substances: hidden at first, shown on request");
  await page.context().close();
}

// The rows of the list stay low, however long a text of theirs is; the details show the whole text.
async function checkLowRows() {
  for (const width of [1600, 1280, 390]) {
    const page = await open({ viewport: { width, height: 900 } }, "#/cosmetics");
    for (const search of ["rose", "cera", "paraben", ""]) {
      await page.locator(`${MAIN} input[aria-label^="INCI name"]`).fill(search);
      await settled(page);
      const heights = await page.locator(`${MAIN} .even-columns tbody tr`).evaluateAll((rows) => rows.map((row) => row.offsetHeight));
      check(heights.length > 0 && Math.max(...heights) <= 64, `cosmetics "${search}" at ${width} px: a row is ${Math.max(...heights)} px high`);
      const box = await page.locator(`${MAIN} .even-columns .scroll`).evaluate((node) => node.scrollWidth - node.clientWidth);
      check(width === 390 || box <= 0, `cosmetics "${search}" at ${width} px: the list scrolls sideways by ${box} px`);
    }
    await page.context().close();
  }
  console.log("cosmetic list: low rows");
}

// A compound shows its own formula, a plant ingredient its plant, and an ingredient without a certain match no picture.
async function checkCosmeticPictures() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/cosmetics");
  for (const [name, source] of [
    ["METHYLPARABEN", "formulas/7456.png"], ["ZEAXANTHIN", "formulas/5280899.png"], ["OLEA EUROPAEA LEAF EXTRACT", "food-pictures/olive"],
    ["ROSE EXTRACT", "plant-pictures/rosa-centifolia"], ["ROSA CANINA FRUIT OIL", "plant-pictures/rosa-canina"], ["BETULA ALBA BARK EXTRACT", "plant-pictures/betula-alba"],
    ["CETETH-12", null], ["CETEARYL ALCOHOL", null], ["PANCREATIN", null], ["CELLULASE", "protein-pictures/3qr3"], ["PAPAIN", "protein-pictures/9pap"], ["HIBISCUS ROSA-SINENSIS LEAF EXTRACT", "plant-pictures/hibiscus-rosa-sinensis"],
    ["SILVER CITRATE", null], ["PEG-10", null], ["CITRUS AURANTIUM DULCIS PEEL EXTRACT", "food-pictures/"],
    ["CHAMOMILLA RECUTITA (MATRICARIA) FLOWER JUICE", "food-pictures/"], ["JOJOBA ALCOHOL", "plant-pictures/simmondsia-chinensis"], ["SH-OLIGOPEPTIDE-1", null],
  ]) {
    await page.locator(`${MAIN} input[aria-label^="INCI name"]`).fill(name);
    await settled(page);
    await page.locator(`${MAIN} .text-button`).and(page.locator(`button:has(:text-is("${name}"))`)).click();
    await settled(page);
    const sources = await page.locator(`${MAIN} figure img`).evaluateAll((all) => all.map((entry) => entry.getAttribute("src")));
    check(source ? sources.length === 1 && sources[0].includes(source) : !sources.length, `${name}: picture ${sources.join() || "none"}, expected ${source}`);
    if (name === "CELLULASE") {
      const caption = await page.locator(`${MAIN} figcaption`).innerText();
      check(caption.includes("Trichoderma reesei (an example;") && caption.includes("PDB 3QR3"), `the caption of an enzyme says: ${caption}`);
    }
    if (name === "ROSE EXTRACT")
      check((await page.locator(`${MAIN} figcaption`).innerText()).startsWith("Shows: Rosa centifolia"), "the plate of a rose does not name its species");
  }
  console.log("cosmetic pictures: formula, plant, protein, none");
  await page.context().close();
}

// Name, organism, text, links and CAS number of an ingredient; an uncertain match says nothing.
async function checkCosmeticDescriptions() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/cosmetics");
  const box = page.locator(`${MAIN} input[aria-label^="INCI name"]`);
  const detail = page.locator(`${MAIN} section[aria-live]`);
  for (const [name, shown, hidden, links] of [
    ["AMMI MAJUS EXTRACT", ["English name", "Ammi majus, family Apiaceae", "Wikipedia article Ammi majus, CC BY-SA 4.0"], ["PubChem"], ["en.wikipedia.org/wiki/Ammi_majus", "cosing/details/"]],
    ["CHAMOMILLA RECUTITA FLOWER EXTRACT", ["Chamomile", "Chamomilla recutita (also called Matricaria chamomilla), family Asteraceae", "Wikipedia article Matricaria chamomilla"], ["PubChem"], ["wiki/Matricaria_chamomilla"]],
    ["CHAMOMILLA VULGARIS FLOWER", ["Chamomile", "Chamomilla vulgaris (also called Matricaria chamomilla), family Asteraceae", "Wikipedia article Matricaria chamomilla"], ["PubChem"], ["wiki/Matricaria_chamomilla"]],
    ["METHYLPARABEN", ["99-76-3 (from CosIng)", "Wikipedia article Methylparaben"], ["Made from"], ["compound/7456", "cosing/details/35342"]],
    ["HELIANTHUS ANNUUS SEED OIL", ["Common sunflower", "family Asteraceae"], ["PubChem"], ["cosing/details/"]],
    ["CETETH-12", ["CosIng"], ["English name", "Made from", "Wikipedia", "PubChem"], ["cosing/details/"]],
    ["CHAMOMILLA RECUTITA (MATRICARIA) FLOWER JUICE", ["Chamomile", "Wikipedia article Matricaria chamomilla"], ["Made from or with"], ["wiki/Matricaria_chamomilla"]],
    ["JOJOBA ALCOHOL", ["Made from or with", "Simmondsia chinensis", "show the source, not the ingredient itself", "Wikipedia article Jojoba"], ["English name"], ["wiki/Jojoba"]],
    ["SYNTHETIC JOJOBA OIL", ["CosIng"], ["Made from or with"], ["cosing/details/"]],
    ["PEG-7 OLIVATE", ["Made from or with", "Olea europaea", "Kind of material", "Polyethylene glycol"], [], ["wiki/Olea_europaea"]],
    ["SH-OLIGOPEPTIDE-1", ["Kind of material", "Peptide"], ["Made from or with"], ["wiki/Peptide"]],
  ]) {
    await box.fill(name);
    await settled(page);
    await page.locator(`${MAIN} button:has(:text-is("${name}"))`).first().click();
    await settled(page);
    const text = await detail.innerText();
    for (const part of shown)
      check(text.includes(part), `${name}: the details lack "${part}"`);
    for (const part of hidden)
      check(!text.includes(part), `${name}: the details show "${part}"`);
    const addresses = await detail.locator("a").evaluateAll((all) => all.map((entry) => entry.href));
    for (const part of links)
      check(addresses.some((address) => address.includes(part)), `${name}: no link to ${part}`);
    await page.locator(`${MAIN} button:has(:text-is("${name}"))`).first().click();
    await settled(page);
  }
  for (const [text, name] of [["99-76-3", "METHYLPARABEN"], ["cashew", "ANACARDIUM OCCIDENTALE EXTRACT"], ["chamomile", "CHAMOMILLA RECUTITA (MATRICARIA) FLOWER JUICE"]]) {
    await box.fill(text);
    await settled(page);
    check(await page.locator(`${MAIN} tbody :text-is("${name}")`).count() === 1, `the search for ${text} does not find ${name}`);
  }
  console.log("cosmetic descriptions: names, organisms, texts, links, CAS numbers");
  await page.context().close();
}

// What the label of a supplement names, and what an allergen is: a text, a link and a drawing, and never those of another plant.
async function checkNamedSources() {
  for (const [route, label, cases] of [
    ["#/supplements", "Ingredient", [
      ["Garlic", ["What the label names", "Allium sativum", "not the product or its dose"], ["wiki/Garlic"], true],
      ["Gotu Kola", ["Centella asiatica"], ["wiki/Centella_asiatica"], true],
      ["African Mango Seed Extract", ["Irvingia gabonensis"], ["wiki/Irvingia_gabonensis"], false],
      ["Peppermint", ["Peppermint"], ["wiki/Peppermint"], true],
      ["L. rhamnosus", ["What the label names"], ["rhamnosus"], false],
    ]],
    ["#/allergens", null, [["Milk", ["Wikipedia"], ["wiki/Milk"], true], ["Peanuts", ["Wikipedia"], ["wiki/Peanut"], true]]],
  ]) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, route);
    for (const [name, shown, links, hasPicture] of cases) {
      if (label) {
        await page.locator(`${MAIN} input[aria-label="${label}"]`).fill(name);
        await settled(page);
      }
      await page.locator(`${MAIN} :is(.bar, .text-button, button):has(:text-is("${name}")), ${MAIN} button:text-is("${name}")`).first().click();
      await settled(page);
      const text = await page.locator(MAIN).innerText();
      for (const part of shown)
        check(text.includes(part), `${name}: the page lacks "${part}"`);
      const addresses = await page.locator(`${MAIN} a`).evaluateAll((all) => all.map((entry) => entry.href));
      for (const part of links)
        check(addresses.some((address) => address.includes(part)), `${name}: no link to ${part}`);
      if (hasPicture)
        check(await page.locator(`${MAIN} img`).count() > 0, `${name}: no drawing`);
      await page.locator(`${MAIN} :is(.bar, .text-button, button):has(:text-is("${name}")), ${MAIN} button:text-is("${name}")`).first().click();
      await settled(page);
    }
    await page.context().close();
  }
  console.log("named sources: supplements and allergens");
}

// The text of Wikipedia on the cards of the foods and the ingredients, and the common name of a substance.
async function checkWikipediaTexts() {
  for (const [address, card, shown, article] of [
    ["#/food/1106", "#food-card", "Nutmeg", "wiki/Nutmeg"], ["#/food/1715", "#food-card", "Lasagna", "wiki/Lasagna"],
    ["#/food/1744", "#food-card", "Macaroni and cheese", "wiki/Macaroni_and_cheese"], ["#/food/1821", "#food-card", "Other dish", null],
    ["#/ingredient/104", ".card", "Niacin", "wiki/Nicotinic_acid"], ["#/ingredient/344", ".card", "chemical element", "wiki/Calcium"],
    ["#/ingredient/804", ".card", "sterol", "wiki/Cholesterol"],
  ]) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, address);
    await settled(page);
    const node = page.locator(`${MAIN} ${card}`);
    const text = await node.innerText();
    const addresses = await node.locator("a").evaluateAll((all) => all.map((entry) => entry.href));
    check(text.includes(shown), `${address}: the card lacks "${shown}"`);
    check(text.includes("Shortened from the Wikipedia article") === (article !== null), `${address}: a text of Wikipedia, expected ${article}`);
    check(article === null || addresses.some((entry) => entry.includes(article)), `${address}: no link to ${article}`);
    await page.context().close();
  }
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient");
  for (const text of ["niacin", "vitamin b3"]) {
    await page.locator(`${MAIN} input[aria-label="Name or synonym"]`).fill(text);
    await settled(page);
    check(await page.locator(`${MAIN} button:has(:text-is("Nicotinic acid"))`).count() >= 1, `the search for ${text} does not find Nicotinic acid`);
  }
  console.log("Wikipedia texts: foods, dishes, ingredients, common names");
  await page.context().close();
}

// What the EU rules and our own ask for: every claim with its status in front, an authorised one with its conditions, a
// refused one with the reason and closed on the card of an ingredient.
async function checkHealthClaims() {
  const read = (page) => page.locator(`${MAIN} .claim`).evaluateAll((nodes) => nodes.map((node) => {
    const facts = Object.fromEntries([...node.querySelectorAll("dt")].map((name) => [name.textContent, name.nextElementSibling.textContent]));
    const [status, quotation] = [node.querySelector(".claim-status"), node.querySelector("blockquote")];
    return {
      code: node.dataset.claim, title: node.querySelector("h3").textContent, status: status.textContent, quotation: quotation.textContent, facts,
      isStatusFirst: Boolean(status.compareDocumentPosition(quotation) & Node.DOCUMENT_POSITION_FOLLOWING),
      isClosed: Boolean(node.closest("details")), wording: node.querySelector(".note:not(h3 *)").textContent,
    };
  }));
  const checkClaims = (claims, place, isCard) => {
    for (const { code, status, quotation, facts, isStatusFirst, isClosed, wording } of claims) {
      check(quotation.trim() && isStatusFirst, `${place} ${code}: no text, or the status is not in front of it`);
      check(facts["EU Register"] === code, `${place} ${code}: no link to the register`);
      if (status === "Authorised in the EU")
        check(facts["Conditions of use"] && !isClosed && wording === "Wording of the legal act.", `${place} ${code}: authorised, but without conditions or not in sight`);
      else if (status === "Not authorised in the EU")
        check(facts["Reason for refusal"] && isClosed === isCard && wording === "Wording as submitted.", `${place} ${code}: refused, but without a reason or not apart`);
      else
        check(status.startsWith("Revoked") && facts["Why revoked"] && facts["Former conditions of use"], `${place} ${code}: revoked, but without the reason`);
    }
  };
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/claims");
  const search = async (text) => { await page.locator(`${MAIN} input[type="search"]`).fill(text); await settled(page); return read(page); };
  let seen = 0;
  for (const status of ["Authorised in the EU", "Not authorised in the EU", "Revoked, no longer authorised in the EU"]) {
    await showAll(page);
    await settled(page);
    await item(page, "Status", status).click();
    await settled(page);
    const claims = await read(page);
    seen += claims.length;
    check(claims.length > 0 && claims.every((claim) => claim.status === status), `claims: the filter "${status}" shows others or nothing`);
    checkClaims(claims, "claims", false);
  }
  await showAll(page);
  await settled(page);
  const [redYeast] = await search("POL-HC-6421");
  check(redYeast?.status.startsWith("Revoked") && redYeast.facts["Why revoked"].includes("2024/2041"), "the revoked claim on red yeast rice lacks its reason");
  const [lescuyer] = await search("POL-HC-8525");
  check(lescuyer?.facts.Protected?.includes("Laboratoire Lescuyer"), "the protected claim does not name who may use it");
  const [tomato] = await search("POL-HC-6259");
  check(tomato && !tomato.facts.Protected, "a protection that has ended is still shown");
  const [creatine] = await search("POL-HC-8493");
  check(creatine?.facts.Footnote && creatine.facts.Restrictions && creatine.facts.Ingredient, "the claim on creatine lacks its footnote, restriction or ingredient");
  // The register's address leads to the opinion on another substance here; the title shows which one is right.
  await search("POL-HC-6841");
  const opinion = page.locator(`${MAIN} .claim a[href="https://doi.org/10.2903/j.efsa.2011.2053"]`);
  check(await opinion.count() === 1 && (await page.locator(`${MAIN} .claim`).innerText()).toLowerCase().includes("caffeine"), "the claim on caffeine does not lead to its own opinion");
  await search("POL-HC-6262");
  check(await page.locator(`${MAIN} .claim`).count() === 1 && await page.locator(`${MAIN} a[href*="efsa_locale"]`).count() === 0, "a dead address of EFSA is linked");
  await page.context().close();

  for (const [address, authorised, about, isForm] of [["#/ingredient/362", 18, "Zinc", false], ["#/ingredient/89044", 8, "Vitamin B12", false], ["#/ingredient/803", 8, "Vitamin B12", true], ["#/ingredient/220", 0, "arginine", false]]) {
    const card = await open({ viewport: { width: 1600, height: 900 } }, address);
    const claims = await read(card);
    seen += claims.length;
    check(claims.filter((claim) => claim.status === "Authorised in the EU").length === authorised, `${address}: not ${authorised} authorised claims`);
    check(claims.length > authorised && claims.some((claim) => claim.title.toLowerCase().includes(about.toLowerCase())), `${address}: no claim about ${about}`);
    check(claims.every((claim) => claim.title.includes("is a form of it") === isForm), `${address}: the claims do not say rightly whether they are about the ingredient itself`);
    checkClaims(claims, address, true);
    await card.context().close();
  }
  const none = await open({ viewport: { width: 1600, height: 900 } }, "#/ingredient/2850");
  check((await none.locator(`${MAIN} .card`).innerText()).includes("this does not mean that one was refused"), "an ingredient without a claim does not say what that means");
  await none.context().close();
  console.log(`health claims: ${seen} read`);
}

async function checkOpinions() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/cosmetics");
  const total = async () => (await page.locator(`${MAIN} h2 .note`).allInnerTexts()).join();
  const whole = await total();
  await page.locator(`${MAIN} [data-key="opinions"]`).click();
  await settled(page);
  check(await total() !== whole, "cosmetics: the chip for committee opinions changes nothing");
  const pick = async (name) => {
    await page.locator(`${MAIN} input[aria-label^="INCI name"]`).fill(name);
    await settled(page);
    await page.locator(`${MAIN} .even-columns button.text-button`, { hasText: new RegExp(`^${name}$`) }).click();
    await settled(page);
    const section = page.locator(`${MAIN} .opinion-section`);
    return { section, entries: await section.locator("li").evaluateAll((nodes) => nodes.map((node) => (
      { text: node.textContent, url: node.querySelector("a").href, isGroup: Boolean(node.closest("details")), detail: node.querySelector(".note").textContent }))) };
  };
  let seen = 0;
  for (const name of ["HYDROGEN PEROXIDE", "TITANIUM DIOXIDE", "TRICLOSAN", "PICRAMIC ACID"]) {
    const { section, entries } = await pick(name);
    seen += entries.length;
    check(entries.length > 0, `${name}: no committee opinion`);
    check((await section.innerText()).includes("not necessarily the position of the European Commission"), `${name}: whose opinion it is does not stand there`);
    for (const isGroup of [false, true]) {
      const dates = entries.filter((entry) => entry.isGroup === isGroup).map((entry) => entry.detail.match(/ · ([0-9]{4}-[0-9]{2}-[0-9]{2})/)?.[1] ?? "");
      check(dates.every((date, place) => place === 0 || date <= dates[place - 1]), `${name}: the opinions are not newest first`);
    }
    check(entries.every((entry) => entry.url.startsWith("http") && /SCCS|SCCP|SCCNFP/.test(entry.detail)), `${name}: an opinion without its address or committee`);
  }
  await page.locator(`${MAIN} [data-key="opinions"]`).click();
  await settled(page);
  const { section, entries } = await pick("AMMI MAJUS EXTRACT");
  check(entries.length === 0 && (await section.innerText()).includes("does not mean that it was never assessed"), "an ingredient without an opinion does not say what that means");
  await page.context().close();
  console.log(`committee opinions: ${seen} read`);
}

async function checkPicking() {
  const page = await open({ viewport: { width: 1600, height: 900 } }, "#/food");
  const title = "Food group";
  const expectChosen = async (names, step) => {
    await settled(page);
    const now = await chosen(page, title);
    check(now.join() === names.join(), `${step}: expected ${names.join(", ") || "nothing"}, chosen ${now.join(", ") || "nothing"}`);
  };
  const [first, second, third] = ["Animal foods", "Aquatic foods", "Baby foods"].map((name) => item(page, title, name));
  await first.click();
  await expectChosen(["Animal foods"], "click");
  await showOthers(page, title);
  await second.click();
  await expectChosen(["Aquatic foods"], "click on another item");
  await showOthers(page, title);
  await first.click({ modifiers: ["Control"] });
  await expectChosen(["Animal foods", "Aquatic foods"], "Ctrl+click adds");
  await item(page, "Compounds", "Cholesterol").click();
  await expectChosen(["Animal foods", "Aquatic foods"], "a click in another list");
  await first.click({ modifiers: ["Meta"] });
  await expectChosen(["Aquatic foods"], "Cmd+click removes");
  await second.click();
  await expectChosen([], "click on the only chosen item");
  // Two quick clicks, the second before the first is loaded.
  await first.click({ modifiers: ["Control"] });
  await second.click({ modifiers: ["Control"] });
  await expectChosen(["Animal foods", "Aquatic foods"], "two quick Ctrl+clicks");
  await showOthers(page, title);
  await third.click();
  await expectChosen(["Baby foods"], "click with several chosen");
  await third.click();
  await settled(page);
  for (const [key, step] of [["Enter", "Enter"], ["Space", "Space"]]) {
    await first.focus();
    await page.keyboard.press(key);
    await expectChosen(["Animal foods"], step);
    check(await first.evaluate((node) => node === document.activeElement), `${step}: the focus is lost`);
    await showOthers(page, title);
    await second.focus();
    await page.keyboard.press(`Control+${key}`);
    await expectChosen(["Animal foods", "Aquatic foods"], `Ctrl+${step}`);
    await second.focus();
    await page.keyboard.press(key);
    await expectChosen(["Aquatic foods"], `${step} with several chosen`);
    await page.keyboard.press(key);
    await expectChosen([], `${step} on the only chosen item`);
  }
  check(!await page.locator(`${list(title)} .multi`).isVisible(), "the Multi button shows without a touch screen");
  await page.context().close();

  const phone = await open({ ...devices["Pixel 7"], defaultBrowserType: undefined }, "#/cosmetics");
  const tap = async (name) => { await item(phone, "Function", name).tap(); await settled(phone); };
  await tap("perfuming");
  await showOthers(phone, "Function");
  await tap("skin conditioning");
  check((await chosen(phone, "Function")).join() === "skin conditioning", "a tap replaces the choice");
  await phone.locator(`${list("Function")} .multi`).tap();
  await showOthers(phone, "Function");
  await tap("perfuming");
  check((await chosen(phone, "Function")).length === 2, "a tap with Multi adds");
  await tap("perfuming");
  check((await chosen(phone, "Function")).join() === "skin conditioning", "a tap with Multi removes");
  await phone.context().close();
  console.log("picking: mouse, keyboard, touch");
}

// Without arguments everything runs; the names of pages or checks run only these: node tests/crossfilter.mjs food checkPicking
const wanted = process.argv.slice(2);
const isWanted = (name) => wanted.length === 0 || wanted.includes(name);
// A check that breaks off is a problem of its own and does not keep the others from running.
const attempt = async (name, run) => {
  try {
    await run();
  } catch (error) {
    problems.push(`${name} broke off: ${error.stack}`);
  }
};
const CHECKS = [
  checkPubmed, checkSorting, checkNameOrder, checkLeftOut, checkFattyAcids, checkNarrowing, checkContains, checkSources, checkDoubtful, checkIngredientCard,
  checkPickedItem, checkListStays, checkRoomOnSheets, checkAllergenReasons, checkClaimIndex, checkCosmeticPictures, checkCosmeticDescriptions, checkNamedSources, checkWikipediaTexts, checkHealthClaims,
  checkOpinions, checkRelatedSubstances, checkLowRows, checkPicking,
];

try {
  for (const [name, page] of Object.entries(PAGES).filter(([name]) => isWanted(name))) {
    await attempt(`checkPage ${name}`, () => checkPage(name, page));
    await attempt(`checkCounts ${name}`, () => checkCounts(name, page));
  }
  for (const run of CHECKS.filter(({ name }) => isWanted(name)))
    await attempt(run.name, run);
} finally {
  await browser.close();
  server.close();
}
assert.ok(checked > 0);
console.log(problems.length ? `${problems.length} of ${checked} checks failed:\n${problems.join("\n")}` : `All ${checked} checks passed.`);
process.exitCode = problems.length ? 1 : 0;
