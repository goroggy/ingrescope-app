// The Allergens page: the allergens EU law names, with the foods or substances linked to them.
import { ALLERGEN_TABLES, createAllergenQueries } from "../data/allergenQueries.js";
import { pictureOfSource } from "../data/sql.js";
import { barList } from "../view/bars.js";
import { drawing, element, factList, formatCount, heading, note, numberCell, substanceLink, table, tableRow, wikipediaText } from "../view/dom.js";
import { structurePicture } from "../view/ingredientCard.js";
import { createNameToggle } from "../view/nameOrder.js";
import { choiceList, createPanel, createSheet } from "../view/picker.js";
import { createRefresher } from "../view/refresher.js";
import { createSorting, sortedPart } from "../view/sortedTable.js";

export const tables = (database) => [...ALLERGEN_TABLES, ...(database.has("food_picture") ? ["food_picture"] : [])];

const SCOPE = {
  biological_source: "Named by where it comes from: every food made from this source counts, whatever substance causes the reaction.",
  substance: "Named as a substance or an extract. The amount matters for the labelling duty, not only the presence.",
};

const FOOD_HEADINGS = [{ label: "Food", key: "food" }, { label: "Group", key: "group" }, { label: "Species", key: "species" }];
const SUBSTANCE_HEADINGS = [
  { label: "Substance", key: "substance" }, { label: "Chemical class", key: "class" }, { label: "Foods with a recorded amount", key: "foods" },
  { label: "US supplements", key: "supplements" }, { label: "EU cosmetic ingredients", key: "cosmetics" },
];

function renderCard(container, { allergen, foods, substances, article, picture }, { queries, sorting, onError }) {
  container.replaceChildren(
    element("section", { class: "panel identity" }, element("div", {},
      element("h1", {}, allergen.allergen_name),
      factList([
        ["Law", allergen.legal_source], ["Area", allergen.allergen_domain === "food" ? "Food labelling" : "Cosmetics labelling"],
        ["Scope", SCOPE[allergen.allergen_grain]],
      ]),
      article ? wikipediaText(article) : null),
      allergen.pubchem_cid !== null ? structurePicture({ pubchem_cid: allergen.pubchem_cid, substance_name: allergen.allergen_name })
        : picture ? drawing(picture, allergen.allergen_name, picture.folder) : null),
    foods.length ? element("section", { class: "panel section" }, heading("Foods", formatCount(foods.length)),
      sortedPart({
        sorting: sorting.foods, rows: foods, load: (sort) => queries.foods(allergen.allergen_id, sort), onError,
        draw: (rows, sort) => table(FOOD_HEADINGS, rows.map((row) =>
          tableRow(element("a", { href: `#/food/${row.food_id}` }, row.food_name), row.food_group, row.scientific_name)), sort),
      })) : "",
    substances.length ? element("section", { class: "panel section" }, heading("Substances", formatCount(substances.length)),
      sortedPart({
        sorting: sorting.substances, rows: substances, load: (sort) => queries.substances(allergen.allergen_id, sort), onError,
        draw: (rows, sort) => table(SUBSTANCE_HEADINGS, rows.map((row) => tableRow(
          substanceLink(row), row.chem_class, numberCell(formatCount(row.food_count)),
          numberCell(formatCount(row.supplement_product_count)), numberCell(formatCount(row.cosmetic_count)))), sort),
      })) : "",
    foods.length + substances.length ? "" : note("No food or substance is linked to this allergen in the data."),
    note("A missing link does not mean that a food is free of an allergen. Read the label of the product."),
  );
}

export async function create(container, { database, onError }) {
  const queries = createAllergenQueries(database);
  const sorting = { foods: createSorting(), substances: createSorting() };
  const allergens = await queries.allergens();
  const inFood = allergens.filter((row) => row.allergen_domain === "food").sort((left, right) => right.food_count - left.food_count);
  const inCosmetics = allergens.filter((row) => row.allergen_domain === "cosmetic").sort((left, right) => left.allergen_name.localeCompare(right.allergen_name, "en"));
  let chosen = inFood[0];

  const byName = createNameToggle("Food allergens", drawFoodPanel);
  const foodPanel = createPanel("Food allergens", { className: "natural", order: byName });
  const cosmeticPanel = createPanel("Fragrance allergens in cosmetics", { className: "tall" });
  const card = element("div", { class: "card" });
  const lists = element("div", { class: "filters list-first" }, foodPanel.node, cosmeticPanel.node);
  const sheet = createSheet(card, lists);
  container.append(element("div", { class: "picker-grid two" }, lists, sheet.node));

  const pick = (row) => () => { location.hash = `#/allergens/${row.allergen_id}`; };
  let shown = null; // the allergen on the card
  function drawFoodPanel() {
    foodPanel.render(barList("Food allergens by number of foods", byName.sorted(inFood.map((row) => ({
      key: String(row.allergen_id), label: row.allergen_name, count: row.food_count, isChosen: row === shown, onPick: pick(row),
    })))), "number of foods");
  }
  const refresh = createRefresher({
    load: async () => {
      const allergen = chosen;
      const [article, picture, foods, substances] = await Promise.all([queries.article(allergen), pictureOfSource(database, allergen),
        queries.foods(allergen.allergen_id, sorting.foods.current()),
        queries.substances(allergen.allergen_id, sorting.substances.current())]);
      return { allergen, foods, substances, article, picture };
    },
    render: (data) => {
      shown = data.allergen;
      drawFoodPanel();
      cosmeticPanel.render(choiceList("Fragrance allergens", inCosmetics.map((row) => ({
        key: String(row.allergen_id), label: row.allergen_name, count: null, isChosen: row === data.allergen, onPick: pick(row),
      }))), formatCount(inCosmetics.length));
      renderCard(card, data, { queries, sorting, onError });
    },
    onError,
  });

  return {
    show: async (id) => {
      if (id)
        chosen = allergens.find((row) => row.allergen_id === Number(id));
      if (!chosen)
        throw new Error(`There is no allergen number ${id}.`);
      await refresh();
      if (id)
        sheet.reveal();
    },
  };
}
