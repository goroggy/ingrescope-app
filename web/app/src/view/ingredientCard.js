// Everything known about one ingredient, section by section. Sections without data are named at the end.
import {
  DRYNESS_TEXT, RECORDS_ARE_NO_WEIGHT, creditedPicture, doubtMark, drawing, element, factList, formatCount, formatQuantity, formatRange, heading, link, methodNote, note, numberCell, proteinPicture, pubmedSearch, drynessMark,
  shownOf, statusDot, statusLabel, table, tableRow, wikipediaText, wordFor,
} from "./dom.js";
import { fattyAcidNamed } from "../model/fattyAcids.js";
import { claimGroups } from "./healthClaims.js";
import { regulationList } from "./regulation.js";
import { sortedPart } from "./sortedTable.js";
import { referenceCell } from "./sourceReference.js";

const pubchemPage = (cid) => `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`;
const SYNONYM_COUNT = 12;

export const structurePicture = ({ pubchem_cid: cid, substance_name: name }) => creditedPicture({
  url: `./substance-pictures/formulas/${cid}.png`,
  alternative: `Structural formula of ${name}`, creator: "PubChem", license: "NCBI policies",
  licenseUrl: "https://www.ncbi.nlm.nih.gov/home/about/policies/", sourceUrl: pubchemPage(cid),
});

export const openFoodFactsNotice = () => note("Contains information from ",
  link("https://world.openfoodfacts.org", "Open Food Facts"), ", which is made available here under the ",
  link("https://opendatacommons.org/licenses/odbl/1-0/", "Open Database License (ODbL)"), ".");

const foodRow = (row) => tableRow(
  element("a", { href: `#/food/${row.food_id}` }, row.food_name), row.food_group,
  element("td", { class: "basis" }, statusDot(row.status), statusLabel(row.status), methodNote(row.analysis_method)),
  numberCell(row.middle === null ? null : formatQuantity(row.middle)),
  numberCell(row.low === null || row.low === row.high ? null : formatRange(row.low, row.high)),
  element("td", { class: "unit" }, row.low === null ? "" : row.quantity_unit, drynessMark(row.is_dryness_unknown), doubtMark(row.is_unit_doubtful)),
  numberCell(formatCount(row.record_count)), referenceCell(row.references, row));

// Open Food Facts estimates a share from the order of the ingredients; only the shares of bulk ingredients are kept.
const hasShare = (row) => row.percent_estimate !== null;
const productTable = (rows, sort) => (rows.some(hasShare)
  ? table(HEADINGS.products, rows.map((row) => productRow(row, true)), sort)
  : table(HEADINGS.products.filter(({ key }) => key !== "share"), rows.map((row) => productRow(row, false)), sort));
const productRow = (row, withShare) => tableRow(
  link(`https://world.openfoodfacts.org/product/${encodeURIComponent(row.code)}`, row.product_name),
  row.brands, row.countries, row.matched_ingredient,
  ...(withShare ? [numberCell(row.percent_estimate === null ? null : `${formatQuantity(row.percent_estimate)}%`)] : []));

// The headings of the tables; the keys are those in ingredientQueries.js.
const HEADINGS = {
  foods: [
    { label: "Food", key: "food" }, { label: "Group", key: "group" }, { label: "Basis", key: "basis" }, { label: "Median", key: "median" },
    { label: "Range", key: "range" }, { label: "Unit", key: "unit" }, { label: "Records", key: "records" }, { label: "Source of the values", key: "source" },
  ],
  supplements: [{ label: "Name on the label", key: "name" }, { label: "Category", key: "category" }, { label: "Products", key: "products" }],
  cosmetics: [{ label: "INCI name", key: "name" }, { label: "Function", key: "function" }, { label: "EU status", key: "status" }],
  products: [
    { label: "Product", key: "product" }, { label: "Brand", key: "brand" }, { label: "Countries", key: "countries" },
    { label: "Ingredient on the label", key: "ingredient" }, { label: "Estimated share", key: "share" },
  ],
};

// Estimates, records without an amount and doubtful records are shown on request only; the button says how many foods they add.
function foodSection({ identity, foods, onlyUnmeasured, zeroFoodCount }, { queries, sorting, onError }, onToggleUnmeasured) {
  const { food_count: measured, unmeasured_food_count: other } = identity;
  const foodsText = (count) => `${formatCount(count)} ${wordFor(count, "food")}`;
  return element("section", { class: "panel section", id: "ingredient-foods" },
    heading("Foods", onlyUnmeasured ? `${formatCount(other)} without a certain amount` : `${formatCount(measured)} with a recorded amount`),
    foods.length ? sortedPart({
      sorting: sorting.foods, rows: foods, onError, load: (sort) => queries.foods(identity.substance_id, onlyUnmeasured, sort),
      draw: (rows, sort) => table(HEADINGS.foods, rows.map(foodRow), sort),
    }) : "",
    foods.length && foods.length < foods[0].match_count ? note(`The first ${formatCount(foods.length)} of ${formatCount(foods[0].match_count)} rows.`) : "",
    foods.length ? note(RECORDS_ARE_NO_WEIGHT, foods.some((row) => row.is_dryness_unknown) ? ` ${DRYNESS_TEXT}` : "",
      foods.some((row) => row.has_range) ? " Some sources give a range; the median is of the single values only." : "") : "",
    other ? element("p", {},
      onlyUnmeasured
        ? `These are the foods where it was only reported without an amount or estimated, or where the record is doubtful or has no source. `
        : `In ${foodsText(other)} it was only reported without an amount or estimated, or the record is doubtful or has no source. `,
      element("button", { type: "button", class: "chip", onclick: onToggleUnmeasured }, onlyUnmeasured ? "Show the recorded amounts" : "Show these instead")) : "",
    zeroFoodCount ? note(`Recorded as zero in ${foodsText(zeroFoodCount)}, not listed here.`) : "");
}

const cosmeticRow = (row) => tableRow(row.inci_name, row.function_all?.toLowerCase() ?? null, row.status);

// The cosmetic ingredients that are this substance; those that are only related to it show on request.
function cosmeticSection({ identity, cosmetics }, { queries, sorting, onError }) {
  const same = cosmetics.filter((row) => row.is_same_substance);
  const related = cosmetics.filter((row) => !row.is_same_substance);
  const cosmeticTable = (rows, ownSorting, isSame) => sortedPart({
    sorting: ownSorting, rows, onError,
    load: async (sort) => (await queries.cosmetics(identity.substance_id, sort)).filter((row) => row.is_same_substance === isSame),
    draw: (found, sort) => table(HEADINGS.cosmetics, found.map(cosmeticRow), sort),
  });
  return {
    title: "EU cosmetic ingredients", rows: cosmetics, countText: formatCount(same.length),
    body: () => element("div", {}, same.length ? cosmeticTable(same, sorting.cosmetics, true) : "",
      related.length ? element("details", { class: "related" },
        element("summary", {}, `${formatCount(related.length)} related ${wordFor(related.length, "ingredient")}, not this substance itself`), cosmeticTable(related, sorting.relatedCosmetics, false)) : ""),
  };
}

function sections(data, { queries, sorting, onError }) {
  const { identity, supplements, regulation, claims } = data;
  return [
    {
      title: "On US supplement labels", rows: supplements,
      body: () => sortedPart({
        sorting: sorting.supplements, rows: supplements, onError, load: (sort) => queries.supplements(identity.substance_id, sort),
        draw: (rows, sort) => table(HEADINGS.supplements, rows.map((row) => tableRow(
          element("a", { href: `#/supplements/${row.supplement_id}` }, row.label_name), row.category, numberCell(formatCount(row.product_count)))), sort),
      }),
    },
    cosmeticSection(data, { queries, sorting, onError }),
    {
      title: "EU health claims", rows: claims, whenEmpty: "EU health claims (this does not mean that one was refused)",
      body: () => claimGroups(claims, identity.substance_name),
    },
    { title: "EU cosmetics regulation", rows: regulation, body: () => regulationList(regulation) },
  ];
}

const countText = (rows) => (rows[0]?.match_count === undefined ? formatCount(rows.length) : shownOf(rows));

// 'Vitamin E is recorded separately as a total. See Vitamin E (225 foods).'
const separateNote = ({ other_id: id, other_name: name, food_count: foods, is_other_total: isTotal }) => element("p", { class: "separate-record" },
  isTotal ? `${name} is recorded separately as a total. See ` : `${name}, one part of it, is recorded separately. See `,
  element("a", { href: `#/ingredient/${id}` }, name), ` (${formatCount(foods)} ${wordFor(foods, "food")}).`);

// tools: { queries, sorting, onError }, for the tables that are sorted.
export function renderIngredient(container, data, tools, onToggleUnmeasured) {
  const { identity, synonyms, functions, allergens, protein, article, picture } = data;
  const all = sections(data, tools);
  const fattyAcid = fattyAcidNamed(identity.substance_name);
  const filled = all.filter(({ rows }) => rows.length);
  const hasFoods = identity.food_count + identity.unmeasured_food_count + data.zeroFoodCount > 0;
  const empty = [...(hasFoods ? [] : ["Foods"]), ...all.filter(({ rows }) => !rows.length).map(({ title, whenEmpty }) => whenEmpty ?? title)].map((title) => title.replace(/^(?!EU|US)./, (letter) => letter.toLowerCase()));
  const family = [identity.chem_superclass, identity.chem_class, identity.chem_subclass].filter(Boolean).join(" › ");
  const products = element("section", { class: "panel section" }, heading("Packaged foods"), note("Loading…"));
  container.replaceChildren(
    element("section", { class: "panel identity" },
      element("div", {},
        element("h1", {}, identity.substance_name),
        fattyAcid ? element("p", {}, fattyAcid.explanation) : null,
        identity.is_ingredient ? null : note("This is a value given for foods and products, not an ingredient, so it is not in the list."),
        article ? wikipediaText(article) : null,
        ...data.separateRecords.map(separateNote),
        factList([
          [wordFor(identity.common_name?.split("; ").length, "Common name"), identity.common_name],
          ["Name in the source", identity.recorded_name],
          ["Chemical family", family], [wordFor(functions.length, "Function"), functions.map((row) => row.function_name).join(", ")],
          [wordFor(allergens.length, "Allergen"), allergens.map((row) => `${row.allergen_name} (EU ${row.allergen_domain} law)`).join(", ")],
          ["Also called", synonyms.slice(0, SYNONYM_COUNT).map((row) => row.synonym).join("; ")
            + (synonyms.length > SYNONYM_COUNT ? `; and ${synonyms.length - SYNONYM_COUNT} more` : "")],
          ["INCI name", identity.inci_name], ["IUPAC name", identity.iupac_name], ["UNII", identity.unii],
          ["PubChem", identity.pubchem_cid === null ? null : link(pubchemPage(identity.pubchem_cid), `CID ${identity.pubchem_cid}`)],
          ["Literature", pubmedSearch(identity)],
        ])),
      protein ? proteinPicture(protein, identity.substance_name)
        : identity.pubchem_cid !== null ? structurePicture(identity)
          : picture ? drawing(picture, identity.substance_name, picture.folder) : null),
    hasFoods ? foodSection(data, tools, onToggleUnmeasured) : "",
    ...filled.map(({ title, rows, body, countText: ownCount }) =>
      element("section", { class: "panel section" }, heading(title, ownCount ?? countText(rows)), body())),
    products,
    empty.length ? note(`Nothing recorded for: ${empty.join(", ")}.`) : "",
  );
  return {
    renderProducts: (rows) => products.replaceChildren(sortedPart({
      sorting: tools.sorting.products, rows, onError: tools.onError, load: (sort) => tools.queries.products(identity.substance_id, sort),
      draw: (found, sort) => [
        heading("Packaged foods", sort.current() !== null ? shownOf(found)
          : found.length > 1 ? `the first ${formatCount(found.length)}${found.some(hasShare) ? ", by estimated share" : ", by name"}` : formatCount(found.length)),
        openFoodFactsNotice(),
        found.length ? productTable(found, sort) : note("No product found."),
      ],
    })),
  };
}
