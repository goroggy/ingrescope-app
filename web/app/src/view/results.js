// The result panels: totals, evidence status, measurements and the card of the chosen food.
import { DOUBTFUL, KINDS, STATUSES, ZERO } from "../model/status.js";
import {
  DRYNESS_TEXT, RECORDS_ARE_NO_WEIGHT, allergenMark, doubtMark, drawing, element, factList, formatCount, formatRange, link, methodNote, note, drynessMark, statusDot, wordFor,
  statusLabel, substanceLink, table, wikipediaText,
} from "./dom.js";
import { sortedPart } from "./sortedTable.js";
import { referenceCell } from "./sourceReference.js";

const MEASUREMENT_HEADINGS = [
  { label: "Compound", key: "compound" }, { label: "Amount", key: "amount" }, { label: "Source of the value", key: "source" },
  { label: "Basis", key: "basis" }, { label: "Food", key: "food" }, { label: "Species", key: "species" }, { label: "Records", key: "records" },
];

export function renderTiles(container, { describedFoods, totals, selectedFoods, foodAllergens }) {
  const tile = (label, value) => element("div", { class: "tile panel" }, element("h2", {}, label), element("strong", {}, value));
  container.replaceChildren(
    tile(wordFor(selectedFoods.length, "Food"), formatCount(selectedFoods.length)),
    tile(wordFor(totals.compound_count, "Compound"), formatCount(totals.compound_count)),
    tile(wordFor(totals.record_count, "Record"), formatCount(totals.record_count)),
    element("div", { class: "tile panel wide" }, element("h2", {}, `EU allergens of ${describedFoods.length === 1 ? "this food" : "these foods"}`),
      foodAllergens.length
        ? element("div", { class: "chips" }, foodAllergens.map((row) =>
          element("span", { class: "tag" }, allergenMark(true), describedFoods.length === 1
            ? row.allergen_name
            : `${row.allergen_name} (${formatCount(row.food_count)} ${wordFor(row.food_count, "food")})`)))
        : element("span", { class: "note" }, describedFoods.every((food) => food.scientific_name)
          ? "None recorded"
          : "Not assessed: allergens are derived from the species, and FooDB names none here. This does not mean allergen-free.")),
  );
}

export function renderStatus(container, { selection, statusCounts }, onToggle) {
  const counts = Object.fromEntries(statusCounts.map((row) => [row.status, row.record_count]));
  const present = [...STATUSES, DOUBTFUL].filter(({ key }) => counts[key]);
  const total = present.reduce((sum, { key }) => sum + counts[key], 0);
  const shareText = (key) => {
    if (key === ZERO.key)
      return "";
    return total ? ` ${((100 * (counts[key] ?? 0)) / total).toFixed(1)}%` : "";
  };
  container.replaceChildren(
    element("h2", {}, "What the records are based on"),
    element("div", { class: "stack", "aria-hidden": "true" }, present.map(({ key, label }) =>
      element("span", { class: key, style: `flex-grow:${counts[key]}`, title: `${label}: ${formatCount(counts[key])}` }))),
    element("div", { class: "chips" }, KINDS.map(({ key, label, hint }) => element("button", {
      type: "button", class: "chip", title: hint, "data-status": key, "aria-pressed": String(selection.status.has(key)),
      onclick: () => onToggle(key),
    }, key === ZERO.key ? null : statusDot(key), `${label} ${formatCount(counts[key] ?? 0)}`,
    element("span", { class: "note" }, shareText(key))))),
  );
}

// Says why there is nothing to see, and offers the records that are switched off.
export function renderNotice(container, { selection, totals, otherCounts, statusCounts }, onShowAll, onShowDoubtful) {
  container.hidden = totals.record_count > 0;
  if (container.hidden)
    return;
  const countOf = ({ key }) => statusCounts.find(({ status }) => status === key)?.record_count ?? 0;
  const zeroCount = countOf(ZERO);
  const doubtfulCount = selection.status.has(DOUBTFUL.key) ? 0 : countOf(DOUBTFUL);
  const otherText = otherCounts.map(({ status, record_count: count }) => `${formatCount(count)} ${statusLabel(status).toLowerCase()}`).join(", ");
  container.replaceChildren(
    element("h2", {}, "No record of the kinds that are switched on"),
    zeroCount ? note(`Recorded as zero: ${formatCount(zeroCount)} ${wordFor(zeroCount, "record")}, with any estimates and records without a stated basis that the zero outweighs.`) : "",
    doubtfulCount ? element("p", {}, `Hidden as doubtful, or without a source and an amount: ${formatCount(doubtfulCount)} ${wordFor(doubtfulCount, "record")}. `,
      element("button", { type: "button", class: "chip", onclick: onShowDoubtful }, "Show the doubtful ones")) : "",
    otherCounts.length
      ? element("p", {}, `There is something else: ${otherText}. `, element("button", { type: "button", class: "chip", onclick: onShowAll }, "Show these too"))
      : doubtfulCount ? "" : note("There are no other records either."),
  );
}

export const renderMeasurements = (container, { measurements, totals, loadMeasurements }, sorting, onError) =>
  container.replaceChildren(sortedPart({
    sorting, rows: measurements, load: loadMeasurements, onError, draw: (rows, sort) => measurementTable(rows, totals, sort),
  }));

function measurementTable(measurements, totals, sort) {
  const shownCount = measurements.reduce((sum, row) => sum + row.record_count, 0);
  const shown = shownCount < totals.record_count
    ? `first ${formatCount(shownCount)} of ${formatCount(totals.record_count)}`
    : "";
  if (!measurements.length)
    return [element("h2", {}, "Records"), note("None to show.")];
  return [
    element("h2", {}, "Records ", element("span", { class: "note" }, shown)),
    note(RECORDS_ARE_NO_WEIGHT, measurements.some((row) => row.is_dryness_unknown) ? ` ${DRYNESS_TEXT}` : ""),
    table(MEASUREMENT_HEADINGS, measurements.map((row) =>
      element("tr", { class: row.status },
        element("td", {}, allergenMark(row.is_allergen), row.is_ingredient ? substanceLink(row) : row.substance_name),
        element("td", { class: "number unit" }, row.lowest === null ? "" : `${formatRange(row.lowest, row.highest)} ${row.quantity_unit}`,
          drynessMark(row.is_dryness_unknown), doubtMark(row.is_unit_doubtful)),
        referenceCell(row.kind === null ? [] : [row], row),
        element("td", { class: "basis" }, statusDot(row.status), statusLabel(row.status), methodNote(row.analysis_method)),
        element("td", {}, row.food_name),
        element("td", {}, row.taxon_name ?? ""),
        element("td", { class: "number" }, formatCount(row.record_count)))), sort),
  ];
}

export function renderFoodCard(container, { describedFoods, picture, article }) {
  if (describedFoods.length !== 1) {
    container.replaceChildren(element("h2", {}, "Chosen food"), note("Pick one food to see its organism and picture."));
    return;
  }
  const [food] = describedFoods;
  const ranks = [food.taxon_phylum, food.taxon_class, food.taxon_order, food.taxon_family, food.taxon_genus];
  container.replaceChildren(
    element("h2", {}, food.food_name),
    picture
      ? drawing(picture, food.food_name)
      : note("No picture with an open licence yet."),
    article ? wikipediaText(article) : "",
    factList([
      ["Group", food.food_group], ["Subgroup", food.food_subgroup], ["Species (Latin)", food.scientific_name],
      ["Species (English)", food.english_common_name], ["Taxon", ranks.filter(Boolean).join(" › ")],
      ["More", element("span", {}, article ? [link(article.article, "Wikipedia"), " · "] : null, link(food.food_source_page_url, "FooDB"))],
    ]),
  );
}
