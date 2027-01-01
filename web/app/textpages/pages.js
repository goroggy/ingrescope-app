// Draws the text pages: one per food, one per substance with a certain amount, and the two lists that lead to them. They are for
// search engines and for readers without JavaScript. Runs in a browser at release time (see write.mjs), on the same tables, rules
// and building blocks as the app, so a page cannot say anything else than the app does.
import { openDatabase } from "../src/data/database.js";
import { articleOf, pictureOfSource, proteinOf } from "../src/data/sql.js";
import { NO_LETTER } from "../src/data/nameOrder.js";
import { fattyAcidNamed } from "../src/model/fattyAcids.js";
import { DATA_PACKAGE } from "../src/model/dataPackage.js";
import { FIRST_KINDS, ZERO } from "../src/model/status.js";
import { structurePicture } from "../src/view/ingredientCard.js";
import { referenceLine } from "../src/view/sourceReference.js";
import {
  DRYNESS_TEXT, RECORDS_ARE_NO_WEIGHT, drawing, drynessMark, element, factList, formatCount, formatQuantity, formatRange, heading, link, methodNote, note, numberCell,
  proteinPicture, pubmedSearch, table, tableRow, wikipediaText, wordFor,
} from "../src/view/dom.js";
import HELD_BACK from "./heldBack.json";
import { assignSlugs } from "./slugs.js";

const TABLES = ["occurrence", "food", "substance", "synonym", "substance_function", "source_reference", "food_allergen",
  "food_picture", "plant_picture", "protein_picture", "wikipedia_text"];
// A median can rest on hundreds of entries. So many are named at the amount; the app lists the rest.
const SOURCES_AT_AMOUNT = 3;
const SYNONYM_COUNT = 12;
const DESCRIPTION_LENGTH = 155; // what a search engine shows of a description

const KINDS = {
  food: { folder: "food", plural: "Foods", home: "foods", route: "food" },
  ingredient: { folder: "ingredient", plural: "Ingredients", home: "substances", route: "ingredient" },
};
const addressOf = (kind, slug) => `${KINDS[kind].folder}/${slug}/`;

let data;

// Everything that stands on the pages, read once. An amount is on a page if the app shows it at first: recorded, above zero, not doubtful.
export async function prepare() {
  const database = await openDatabase();
  await database.load(TABLES);
  const { query } = database;
  const kinds = FIRST_KINDS.map((kind) => `'${kind}'`).join(", ");
  const all = await query("SELECT * FROM food ORDER BY food_name");
  const heldBack = all.filter((row) => HELD_BACK.foods.includes(row.food_name));
  if (heldBack.length !== HELD_BACK.foods.length)
    throw new Error("heldBack.json names a food that is not in the data");
  const foods = all.filter((row) => !heldBack.includes(row));
  const isShown = `kind IN (${kinds}) AND highest > 0`;
  const heldBackIds = heldBack.map((row) => row.food_id).join(",") || "NULL";
  const amounts = await query(`
    WITH shown AS (SELECT * FROM occurrence WHERE ${isShown} AND food_id IN (${foods.map((row) => row.food_id).join(",")})),
    groups AS (
      SELECT food_id, substance_id, quantity_unit, analysis_method, min(lowest) AS low, median(quantity_value) AS middle, max(highest) AS high,
             count(quantity_low) > 0 AS has_range, bool_or(is_dryness_unknown) AS is_dryness_unknown, bool_or(is_unit_doubtful) AS is_unit_doubtful, count(*) AS record_count
      FROM shown GROUP BY food_id, substance_id, quantity_unit, analysis_method),
    sources AS (
      SELECT food_id, substance_id, quantity_unit, analysis_method, reference_id, count(*) OVER same AS source_count,
             row_number() OVER (same ORDER BY kind = 'publication' DESC, kind, reference, reference_id) AS place
      FROM (SELECT DISTINCT food_id, substance_id, quantity_unit, analysis_method, reference_id FROM shown) JOIN source_reference USING (reference_id)
      WINDOW same AS (PARTITION BY food_id, substance_id, quantity_unit, analysis_method)),
    first_sources AS (
      SELECT food_id, substance_id, quantity_unit, analysis_method, any_value(source_count) AS source_count, string_agg(reference_id::VARCHAR, ',' ORDER BY place) AS reference_ids
      FROM sources WHERE place <= ${SOURCES_AT_AMOUNT} GROUP BY food_id, substance_id, quantity_unit, analysis_method),
    zeros AS (
      SELECT food_id, substance_id, quantity_unit, analysis_method, count(*) AS zero_count
      FROM occurrence WHERE kind = '${ZERO.key}' AND status = 'quantified' GROUP BY food_id, substance_id, quantity_unit, analysis_method)
    SELECT groups.*, source_count, reference_ids, zero_count
    FROM groups LEFT JOIN zeros ON groups.food_id = zeros.food_id AND groups.substance_id = zeros.substance_id
         AND groups.quantity_unit IS NOT DISTINCT FROM zeros.quantity_unit AND groups.analysis_method IS NOT DISTINCT FROM zeros.analysis_method
    LEFT JOIN first_sources ON groups.food_id = first_sources.food_id AND groups.substance_id = first_sources.substance_id
         AND groups.quantity_unit IS NOT DISTINCT FROM first_sources.quantity_unit AND groups.analysis_method IS NOT DISTINCT FROM first_sources.analysis_method`);
  const unsourced = amounts.filter((row) => !row.reference_ids || row.quantity_unit === null);
  if (unsourced.length)
    throw new Error(`${unsourced.length} amounts have no source or no unit, e.g. food ${unsourced[0].food_id}, substance ${unsourced[0].substance_id}`);

  const byId = (rows, key) => new Map(rows.map((row) => [row[key], row]));
  const grouped = (rows, key) => Map.groupBy(rows, (row) => row[key]);
  const substances = await query(`SELECT * FROM substance WHERE substance_id IN (${[...new Set(amounts.map((row) => row.substance_id))].join(",")}) ORDER BY name_key, substance_name`);
  const described = substances.filter((row) => row.is_ingredient);
  data = {
    database, foods: byId(foods, "food_id"), substances: byId(substances, "substance_id"), described,
    references: byId(await query("SELECT * FROM source_reference"), "reference_id"),
    amountsOfFood: grouped(amounts, "food_id"), amountsOfSubstance: grouped(amounts, "substance_id"),
    allergens: grouped(await query("SELECT food_id, allergen_name FROM food_allergen ORDER BY allergen_name"), "food_id"),
    synonyms: grouped(await query("SELECT * FROM synonym ORDER BY length(synonym), synonym"), "substance_id"),
    functions: grouped(await query("SELECT * FROM substance_function ORDER BY function_name"), "substance_id"),
    heldBackCounts: new Map((await query(`SELECT substance_id, count(DISTINCT food_id) AS count FROM occurrence WHERE ${isShown} AND food_id IN (${heldBackIds}) GROUP BY substance_id`))
      .map((row) => [row.substance_id, row.count])),
    slugs: { food: assignSlugs(foods, "food_id", "food_name"), ingredient: assignSlugs(described, "substance_id", "substance_name") },
  };
  return [
    { kind: "start", list: "food" }, { kind: "start", list: "ingredient" },
    ...foods.map((row) => ({ kind: "food", id: row.food_id })), ...described.map((row) => ({ kind: "ingredient", id: row.substance_id })),
  ];
}

const pageLink = (kind, id, text) => element("a", { href: addressOf(kind, data.slugs[kind].get(id)) }, text);

// The unit that most amounts have comes first, then the larger amount.
function inOrder(amounts) {
  const units = Map.groupBy(amounts, (row) => row.quantity_unit);
  const size = (row) => row.middle ?? row.low;
  return [...amounts].sort((left, right) => units.get(right.quantity_unit).length - units.get(left.quantity_unit).length
    || left.quantity_unit.localeCompare(right.quantity_unit, "en") || size(right) - size(left));
}

// Every source that the amounts of a page name, numbered in the order of the page.
function sourceList(address) {
  const numbers = new Map();
  const numberOf = (id) => numbers.get(id) ?? numbers.set(id, numbers.size + 1).get(id);
  return {
    cell: ({ reference_ids: ids, source_count: count }) => {
      const shown = ids.split(",").map(Number);
      return element("td", { class: "sources" },
        shown.flatMap((id, place) => [place ? ", " : null, element("a", { href: `${address}#source-${numberOf(id)}` }, String(numberOf(id)))]),
        count > shown.length ? ` and ${formatCount(count - shown.length)} more` : null);
    },
    section: () => element("section", { class: "panel" }, heading("Sources of the amounts"),
      element("ol", {}, [...numbers.keys()].map((id) => element("li", { id: `source-${numbers.get(id)}` }, referenceLine(data.references.get(id)))))),
  };
}

const amountCells = (row, sources) => [
  numberCell(row.middle === null ? null : formatQuantity(row.middle)), numberCell(row.low === row.high ? null : formatRange(row.low, row.high)),
  element("td", { class: "unit" }, row.quantity_unit, drynessMark(row.is_dryness_unknown), methodNote(row.analysis_method)),
  element("td", { class: "number" }, formatCount(row.record_count), row.zero_count === null ? null : note(`and ${formatCount(row.zero_count)} of zero`)), sources.cell(row),
];
const amountNotes = (amounts) => note(RECORDS_ARE_NO_WEIGHT, amounts.some((row) => row.is_dryness_unknown) ? ` ${DRYNESS_TEXT}` : "",
  amounts.some((row) => row.has_range) ? " Some sources give a range; the median is of the single values only." : "",
  amounts.some((row) => row.zero_count !== null) ? " “And 2 of zero” counts further records that found none; the median and the range leave them out, so they can be too high for the food as a whole." : "",
  amounts.some((row) => row.source_count > SOURCES_AT_AMOUNT) ? " Where an amount rests on more sources than are named here, the app lists them all." : "");
const appLink = (kind, id, text) => element("p", {}, element("a", { class: "open", href: `./#/${KINDS[kind].route}/${id}` }, text));
const LEFT_OUT = "This page shows recorded amounts above zero only. Predictions of FooDB, records without an amount and doubtful records are not on it; the app can show them, marked as such. A missing substance does not mean that the food has none.";

// A description is cut between two names, never inside one.
function described(start, names) {
  let text = start;
  for (const [place, name] of names.entries()) {
    const longer = `${text}${place ? ", " : " "}${name}`;
    if (longer.length >= DESCRIPTION_LENGTH)
      break;
    text = longer;
  }
  return `${text}.`;
}

async function foodPage(id) {
  const { database, foods, substances, amountsOfFood, allergens } = data;
  const food = foods.get(id);
  const address = addressOf("food", data.slugs.food.get(id));
  const amounts = inOrder(amountsOfFood.get(id) ?? []);
  const sources = sourceList(address);
  const substanceCount = new Set(amounts.filter((row) => substances.get(row.substance_id).is_ingredient).map((row) => row.substance_id)).size;
  const [picture, article] = await Promise.all([pictureOfSource(database, { picture_plant_file: null, picture_food_id: id }), articleOf(database.query, food)]);
  const counted = `${formatCount(substanceCount)} ${wordFor(substanceCount, "substance")}`;
  const nameOf = (row) => substances.get(row.substance_id).substance_name;
  const rows = amounts.map((row) => tableRow(
    substances.get(row.substance_id).is_ingredient ? pageLink("ingredient", row.substance_id, nameOf(row)) : nameOf(row), ...amountCells(row, sources)));
  return {
    address, title: amounts.length ? `${food.food_name}: what is in it, amounts and sources` : food.food_name, kind: "food",
    description: amounts.length ? described(`${food.food_name}: recorded amounts of ${counted} with their sources:`, [...new Set(amounts.map(nameOf))])
      : `${food.food_name} in IngreScope: group, species and picture. No certain amount of a substance is recorded.`,
    body: [
      element("section", { class: "panel identity" },
        element("div", {}, element("h1", {}, food.food_name), article ? wikipediaText(article) : null,
          factList([
            ["Group", food.food_group], ["Subgroup", food.food_subgroup], ["Species (Latin)", food.scientific_name], ["Species (English)", food.english_common_name],
            [wordFor(allergens.get(id)?.length, "EU allergen"), allergens.get(id)?.map((row) => row.allergen_name).join(", ") ?? null],
            ["More", element("span", {}, article ? [link(article.article, "Wikipedia"), " · "] : null, link(food.food_source_page_url, "FooDB"))],
          ]),
          appLink("food", id, `Open ${food.food_name} in the app`)),
        picture ? drawing(picture, food.food_name) : null),
      element("section", { class: "panel" }, heading("Recorded amounts", amounts.length ? counted : ""),
        amounts.length ? [table(["Substance", "Median", "Range", "Unit", "Records", "Sources"], rows), amountNotes(amounts)] : note("No certain amount is recorded for this food."),
        note(LEFT_OUT)),
      amounts.length ? sources.section() : null,
    ],
  };
}

const heldBackText = (count) => (count === undefined ? "" : ` ${formatCount(count)} more ${wordFor(count, "food")} with a recorded amount ${count === 1 ? "is" : "are"} left out here, because the amounts of the main components do not add up and have to be checked.`);

async function ingredientPage(id) {
  const { database, foods, substances, amountsOfSubstance, synonyms, functions } = data;
  const substance = substances.get(id);
  const address = addressOf("ingredient", data.slugs.ingredient.get(id));
  const amounts = inOrder(amountsOfSubstance.get(id));
  const sources = sourceList(address);
  const foodCount = new Set(amounts.map((row) => row.food_id)).size;
  const counted = `${formatCount(foodCount)} ${wordFor(foodCount, "food")}`;
  const [article, protein, borrowed] = await Promise.all([articleOf(database.query, substance), proteinOf(database.query, substance), pictureOfSource(database, substance)]);
  const fattyAcid = fattyAcidNamed(substance.substance_name);
  const others = synonyms.get(id)?.map((row) => row.synonym) ?? [];
  const rows = amounts.map((row) => tableRow(pageLink("food", row.food_id, foods.get(row.food_id).food_name), ...amountCells(row, sources)));
  return {
    address, title: `${substance.substance_name} in foods: amounts and sources`, kind: "ingredient",
    description: described(`${substance.substance_name}: recorded amounts in ${counted}, with their sources:`, [...new Set(amounts.map((row) => foods.get(row.food_id).food_name))]),
    body: [
      element("section", { class: "panel identity" },
        element("div", {}, element("h1", {}, substance.substance_name), fattyAcid ? element("p", {}, fattyAcid.explanation) : null, article ? wikipediaText(article) : null,
          factList([
            [wordFor(substance.common_name?.split("; ").length, "Common name"), substance.common_name],
            ["Chemical family", [substance.chem_superclass, substance.chem_class, substance.chem_subclass].filter(Boolean).join(" › ")],
            [wordFor(functions.get(id)?.length, "Function"), functions.get(id)?.map((row) => row.function_name).join(", ") ?? null],
            ["Also called", others.slice(0, SYNONYM_COUNT).join("; ") + (others.length > SYNONYM_COUNT ? `; and ${others.length - SYNONYM_COUNT} more` : "")],
            ["IUPAC name", substance.iupac_name], ["Literature", pubmedSearch(substance)],
          ]),
          appLink("ingredient", id, `Open ${substance.substance_name} in the app, with supplements, cosmetics and EU health claims`)),
        protein ? proteinPicture(protein, substance.substance_name) : substance.pubchem_cid !== null ? structurePicture(substance)
          : borrowed ? drawing(borrowed, substance.substance_name, borrowed.folder) : null),
      element("section", { class: "panel" }, heading("Foods with a recorded amount", formatCount(foodCount)),
        table(["Food", "Median", "Range", "Unit", "Records", "Sources"], rows), amountNotes(amounts), note(LEFT_OUT, heldBackText(data.heldBackCounts.get(id)))),
      sources.section(),
    ],
  };
}

// Foods without a group, and substances without a letter in the name.
const LAST_PART = "Other";

// The list of all pages of one kind: foods by group, substances by letter.
function startPage(kind) {
  const { foods, described: ingredients } = data;
  const entries = kind === "food"
    ? [...foods.values()].map((row) => ({ part: row.food_group ?? LAST_PART, id: row.food_id, name: row.food_name }))
    : ingredients.map((row) => ({ part: row.name_key.startsWith(NO_LETTER) ? LAST_PART : row.name_key[0].toUpperCase(), id: row.substance_id, name: row.substance_name }));
  // The source writes one group both as "Herbs and Spices" and as "Herbs and spices".
  const parts = [...Map.groupBy(entries, (entry) => entry.part.toLowerCase()).values()].map((found) => [found[0].part, found])
    .sort(([left], [right]) => (left === LAST_PART) - (right === LAST_PART) || left.localeCompare(right, "en"));
  const { folder, plural, home } = KINDS[kind];
  return {
    address: `${folder}/`, kind, title: `${plural} from A to Z`,
    description: `All ${formatCount(entries.length)} ${home} with a page of their own in IngreScope: recorded amounts, each with its source.`,
    body: [
      element("section", { class: "panel" }, element("h1", {}, plural), element("p", {}, `${formatCount(entries.length)} ${home}. Each page lists the recorded amounts with their sources.`)),
      ...parts.map(([part, found]) => element("section", { class: "panel" }, heading(part, formatCount(found.length)),
        element("ul", { class: "names" }, found.map((entry) => element("li", {}, pageLink(kind, entry.id, entry.name)))))),
    ],
  };
}

const PAGES = { start: ({ list }) => startPage(list), food: ({ id }) => foodPage(id), ingredient: ({ id }) => ingredientPage(id) };

// site: the public address of the app. Every address on a page starts from the folder of the app, two or one levels up.
function documentOf({ address, title, description, kind, body }, site) {
  const head = element("head", {}, element("meta", { charset: "utf-8" }), element("base", { href: address.split("/").slice(1).map(() => "../").join("") }),
    element("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }), element("title", {}, `${title} · IngreScope`),
    element("meta", { name: "description", content: description }), element("link", { rel: "canonical", href: new URL(address, site).href }),
    element("link", { rel: "icon", href: "./icon.svg", type: "image/svg+xml" }), element("link", { rel: "stylesheet", href: "./text-pages.css" }));
  const page = element("body", {},
    element("header", {}, element("a", { class: "brand", href: "./" }, "IngreScope"),
      element("nav", { "aria-label": "Pages" }, Object.entries(KINDS).map(([key, { folder, plural }]) => element("a", { href: `${folder}/`, "aria-current": key === kind }, plural)),
        element("a", { href: "./#/sources" }, "Sources"))),
    element("main", {}, body),
    element("footer", {},
      element("p", {}, "Data: ", element("a", { href: "https://creativecommons.org/licenses/by-nc/4.0/", rel: "license" }, "CC BY-NC 4.0"), ", inherited from ", link("https://foodb.ca", "FooDB"), ". ",
        element("a", { href: "./#/sources" }, "Sources, licences and how reliable it is"), ". Cite or download the data: ",
        link(`https://doi.org/${DATA_PACKAGE.doi}`, `version ${DATA_PACKAGE.version} on Zenodo`), "."),
      element("p", {}, "Errors remain in the data, so open the source before you rely on a number. Not medical, dietary or regulatory advice.")));
  return `<!doctype html>\n${element("html", { lang: "en" }, head, page).outerHTML}\n`;
}

export const render = (requests, site) => Promise.all(requests.map(async (request) => {
  const page = await PAGES[request.kind](request);
  return { address: page.address, html: documentOf(page, site) };
}));
