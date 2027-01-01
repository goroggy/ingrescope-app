// The EU Cosmetic Ingredients page: INCI names with their function and their place in the EU annexes.
import { COSMETIC_TABLES, createCosmeticQueries } from "../data/cosmeticQueries.js";
import { barRows } from "../view/bars.js";
import { allergenMark, cosmeticSubstance, cosmeticSubstanceShort, drawing, element, factList, heading, link, note, proteinPicture, pubmedSearch, shortened, table, tableRow, wikipediaText, wordFor } from "../view/dom.js";
import { choiceTags, createFilterBar } from "../view/filterBar.js";
import { createFilterList, valueChoices } from "../view/filterList.js";
import { structurePicture } from "../view/ingredientCard.js";
import { opinionSection } from "../view/cosmeticOpinions.js";
import { createNameOrder } from "../view/nameOrder.js";
import { createSheet, keepingRowInPlace, replaceKeepingPlace, searchBox, toggleChip } from "../view/picker.js";
import { withPicked } from "../view/pickedItem.js";
import { createRefresher } from "../view/refresher.js";
import { regulationList } from "../view/regulation.js";
import { sourceSection, withPictures } from "../view/cosmeticSources.js";
import { createSorting } from "../view/sortedTable.js";

export const tables = (database) => [...COSMETIC_TABLES, ...(database.has("food_picture") ? ["food_picture"] : [])];

const HEADINGS = [
  "", { label: "INCI name", key: "name" }, { label: "English name", key: "englishName" }, { label: "Function", key: "function" },
  { label: "EU status", key: "status" }, { label: "Limit or permitted use", key: "limit" }, { label: "Substance", key: "substance" },
];
const ALLERGEN_FILTER = "Linked to a fragrance allergen";

// Why the warning sign stands beside it. A shared CAS number is a weak link: it often covers every part of a plant.
function allergenReason(row, entries, allergens) {
  if (row.allergen_basis === "annex_entry")
    return "Its entry in Annex III, below, asks for it to be indicated on the label above a certain amount.";
  if (row.allergen_basis === "label_name")
    return "Named as a fragrance allergen in Annex III of the EU Cosmetics Regulation: above a certain amount it has to be indicated on the label.";
  if (row.allergen_basis !== "shared_cas" || allergens.length === 0)
    throw new Error(`${row.inci_name}: no reason is given for its allergen mark (${row.allergen_basis})`);
  const names = allergens.join(" and ");
  if (row.is_same_substance)
    return `It is ${names}, which EU law names as a fragrance allergen.`;
  if (entries.some((entry) => entry.annex === "III"))
    return `It is one of the substances meant by ${names}, which EU law names as a fragrance allergen.`;
  return `Only through a CAS number shared with ${names}. CosIng gives no such entry for this ingredient itself. `
    + "It may be a different material, such as another part of the same plant, and then the labelling duty may not apply.";
}

const noFilter = () => ({ search: "", functionName: new Map(), status: new Map(), onlyAllergens: false, onlyWithOpinion: false });
const readable = (functions) => functions?.toLowerCase().replaceAll("uv ", "UV ").replaceAll("ph ", "pH ") ?? null;

export async function create(container, { database, onError }) {
  const queries = createCosmeticQueries(database);
  let filter = noFilter();
  let picked = null; // the row of the picked ingredient
  const sorting = createSorting();
  const sort = { current: sorting.current, pick: (key) => { sorting.toggle(key); order.leave(); refresh(); } };
  const order = createNameOrder("Cosmetic ingredients", () => refresh(), () => sorting.clear());

  const statusPanel = createFilterList("EU status", {
    selected: () => filter.status, onChange: (status) => change({ status }), hasNameOrder: true, className: "natural",
  });
  const chips = element("div", { class: "chips" });
  statusPanel.node.append(chips);
  const functionPanel = createFilterList("Function", {
    selected: () => filter.functionName, onChange: (functionName) => change({ functionName }), draw: barRows, hasNameOrder: true, className: "tall",
  });
  const search = searchBox("INCI name, English name or CAS number", (text) => change({ search: text }));
  const list = element("div", { class: "panel-content even-columns" });
  order.watch(list);
  const listDetail = element("span", { class: "note" });
  const detail = element("section", { class: "panel section", "aria-live": "polite" });
  const listPanel = element("section", { class: "panel filter tall" },
    element("div", { class: "head" }, element("h2", {}, "Cosmetic ingredients ", listDetail), order.button), search, order.letterRow, list);
  const sheet = createSheet(element("div", { class: "card" }, detail), listPanel);
  // The sheet takes its place beside the list only while something is picked; the list then shows the names alone.
  const grid = element("div", { class: "picker-grid names-and-sheet" },
    element("div", { class: "filters" }, statusPanel.node, functionPanel.node),
    element("div", { class: "card" }, listPanel,
      note("CosIng is informative and has no legal value. A name in it does not mean that the ingredient is approved.")),
    sheet.node);
  container.append(grid);

  const filterBar = createFilterBar(container, {
    tags: () => [
      ...(picked === null ? [] : [{ label: picked.inci_name, onRemove: () => pick(picked) }]),
      ...choiceTags(filter.status, (status) => change({ status })),
      ...choiceTags(filter.functionName, (functionName) => change({ functionName }), readable),
      ...(filter.onlyAllergens ? [{ label: ALLERGEN_FILTER, onRemove: () => change({ onlyAllergens: false }) }] : []),
      ...(filter.onlyWithOpinion ? [{ label: "With a committee opinion", onRemove: () => change({ onlyWithOpinion: false }) }] : []),
    ],
    onReset: () => {
      picked = null;
      search.value = "";
      change(noFilter());
    },
  });

  function change(part) {
    filter = { ...filter, ...part };
    order.filterChanged();
    return refresh();
  }

  // A second click on the picked ingredient lets it go.
  async function pick(row) {
    picked = row.cosmetic_ingredient_id === picked?.cosmetic_ingredient_id ? null : row;
    await keepingRowInPlace(list, row.cosmetic_ingredient_id, refresh);
    if (picked)
      sheet.reveal();
  }

  // The 3D structure of a protein, the formula of a compound, or the plant that an extract is made from.
  function pictureOf(row, { plant, plate, protein }) {
    if (protein)
      return proteinPicture(protein, row.inci_name);
    if (row.formula_cid !== null)
      return structurePicture({ pubchem_cid: row.formula_cid, substance_name: row.inci_name });
    if (plate)
      return drawing(plate, row.inci_name, "plant-pictures");
    return plant ? drawing(plant, row.inci_name) : null;
  }

  // The sources of a derivative or a mixture, each with its picture if there are only a few.
  const sourcesOf = async (ingredientId) => withPictures(database, await queries.sources(ingredientId));

  // Pages about the ingredient elsewhere.
  const pages = (row, article) => element("p", {}, "More about it: ", [
    ...(article ? [["Wikipedia", article.article]] : []),
    ["CosIng", `https://ec.europa.eu/growth/tools-databases/cosing/details/${row.cosing_id}`],
    ...(row.formula_cid === null ? [] : [["PubChem", `https://pubchem.ncbi.nlm.nih.gov/compound/${row.formula_cid}`]]),
  ].flatMap(([name, url], place) => [place ? " · " : "", link(url, name)]),
  // Only for the substance itself, not for one that is merely related.
  row.substance_id !== null && row.is_same_substance ? [" · ", pubmedSearch(row)] : null);

  const madeFrom = (row) => (row.organism === null ? null
    : element("span", {}, element("i", {}, row.organism),
      row.organism_synonym === null ? "" : [" (also called ", element("i", {}, row.organism_synonym), ")"], row.family === null ? "" : `, family ${row.family}`));

  function renderDetail(row, entries, allergens, opinions, pictures, article, sources) {
    sheet.node.hidden = row === null;
    grid.classList.toggle("open", row !== null);
    if (row === null)
      return;
    if (detail.dataset.shown !== String(row.cosmetic_ingredient_id))
      detail.parentElement.scrollTop = 0;
    detail.dataset.shown = row.cosmetic_ingredient_id;
    detail.replaceChildren(
      element("div", { class: "head" }, element("h1", {}, row.inci_name),
        element("button", { type: "button", class: "chip close", onclick: () => pick(row) }, "Close ×")),
      element("div", { class: "identity" },
        element("div", {},
          factList([
            ["English name", row.english_name], ["Made from", madeFrom(row)],
            [wordFor(row.function_all?.split(",").length, "Function"), readable(row.function_all)], 
            [wordFor(row.cas_rn?.split(",").length, "CAS number"), row.cas_rn && `${row.cas_rn} (from CosIng)`], ["EC number", row.ec_no], ["EU status", row.status], ["Note in CosIng", row.restriction_note],
            ["Fragrance allergen", row.is_allergen ? allergenReason(row, entries, allergens) : null],
            ["Limit or permitted use", row.max_concentration], ["Substance", cosmeticSubstance(row)],
          ]),
          article ? wikipediaText(article) : null,
          pages(row, article)),
        pictureOf(row, pictures)),
      sourceSection(sources),
      entries.length ? regulationList(entries) : note("CosIng names no annex of the EU Cosmetics Regulation for this ingredient. This does not mean that every use is allowed."),
      opinionSection(opinions));
  }

  const refresh = createRefresher({
    load: async () => {
      const asked = picked;
      if (asked && !await queries.passes({ ...filter, id: asked.cosmetic_ingredient_id }) && picked === asked)
        picked = null; // A later filter excludes it.
      // The picked ingredient narrows the other lists, but not its own.
      const pickedRow = picked;
      const narrowed = { ...filter, id: pickedRow === null ? null : pickedRow.cosmetic_ingredient_id };
      const [statuses, functions, found, entries, allergens, opinions, plant, plate, protein, article, sources] = await Promise.all([
        queries.statuses(narrowed), queries.functions(narrowed), queries.list({ ...filter, id: null }, sorting.current(), order.current()),
        pickedRow === null ? [] : queries.annexes(pickedRow.cosmetic_ingredient_id),
        pickedRow === null ? [] : queries.allergensOf(pickedRow),
        pickedRow === null ? [] : queries.opinions(pickedRow.cosmetic_ingredient_id),
        pickedRow === null || pickedRow.picture_food_id === null ? null : queries.picture(pickedRow.picture_food_id),
        pickedRow === null || pickedRow.picture_plant_file === null ? null : queries.plate(pickedRow.picture_plant_file),
        queries.protein(pickedRow),
        queries.article(pickedRow),
        pickedRow === null ? [] : sourcesOf(pickedRow.cosmetic_ingredient_id),
      ]);
      return { statuses, functions, found, pickedRow, entries, allergens, opinions, pictures: { plant, plate, protein }, article, sources };
    },
    render: ({ statuses, functions, found, pickedRow, entries, allergens, opinions, pictures, article, sources }) => {
      const { rows } = found;
      order.render(found);
      statusPanel.render(valueChoices(statuses, filter.status, 0));
      replaceKeepingPlace(chips, toggleChip("allergens", ALLERGEN_FILTER, filter.onlyAllergens,
        () => change({ onlyAllergens: !filter.onlyAllergens }), allergenMark(true)),
      toggleChip("opinions", "With a committee opinion", filter.onlyWithOpinion, () => change({ onlyWithOpinion: !filter.onlyWithOpinion })));
      functionPanel.render(valueChoices(functions, filter.functionName, 0).map((choice) => ({ ...choice, label: readable(choice.label) })));
      listDetail.textContent = order.shownText(rows);
      replaceKeepingPlace(list, table(HEADINGS, withPicked(rows, pickedRow, "cosmetic_ingredient_id").map((row) => tableRow(
        allergenMark(row.is_allergen),
        element("button", {
          type: "button", class: "text-button", "data-key": String(row.cosmetic_ingredient_id), onclick: () => pick(row),
          "aria-pressed": String(row.cosmetic_ingredient_id === pickedRow?.cosmetic_ingredient_id),
        }, shortened(row.inci_name)),
        row.english_name === null && row.made_from !== null ? element("span", { class: "note shortened" }, `from ${row.made_from}`) : shortened(row.english_name),
        shortened(readable(row.function_all)), shortened(row.status), shortened(row.max_concentration), cosmeticSubstanceShort(row))), sort));
      renderDetail(pickedRow, entries, allergens, opinions, pictures, article, sources);
      filterBar.update();
    },
    onError,
  });

  await refresh();
  return { filterBar: filterBar.node, show: async () => {} };
}
