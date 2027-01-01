// The Ingredient page: find a substance, see everything recorded about it.
import { INGREDIENT_TABLES, createIngredientQueries } from "../data/ingredientQueries.js";
import { pictureOfSource } from "../data/sql.js";
import { allergenMark, element, note } from "../view/dom.js";
import { renderIngredient } from "../view/ingredientCard.js";
import { choiceTags, createFilterBar } from "../view/filterBar.js";
import { createFilterList, treeChoices, valueChoices } from "../view/filterList.js";
import { choicesByName, createNameOrder } from "../view/nameOrder.js";
import { choiceList, createPanel, createSheet, keepingRowInPlace, toggleChip } from "../view/picker.js";
import { createPickedItem, withPicked } from "../view/pickedItem.js";
import { createRefresher } from "../view/refresher.js";
import { createSorting } from "../view/sortedTable.js";

export const tables = (database) => [...INGREDIENT_TABLES, "plant_picture", ...(database.has("food_picture") ? ["food_picture"] : [])];

const noFilter = () => ({ search: "", family: new Map(), functionName: new Map(), onlyAllergens: false });

export async function create(container, { database, onError }) {
  const queries = createIngredientQueries(database);
  const picked = createPickedItem("ingredient");
  const sorting = Object.fromEntries(["foods", "supplements", "cosmetics", "relatedCosmetics", "products"]
    .map((name) => [name, createSorting()]));
  let filter = noFilter();
  let cardId = null; // the picked ingredient, or else the first one of the list
  let requestedId; // the ingredient the card was last asked to show
  let scrolledId = null;
  let pickedName = null;
  let unmeasuredId = null; // the ingredient whose foods without a certain amount are shown; every other one starts with the amounts

  const notRecorded = () => [note(picked.id() === null ? "Nothing matches." : "Not recorded for this ingredient.")];
  const order = createNameOrder("Ingredients", () => refreshList());
  const familyPanel = createFilterList("Chemical family", {
    selected: () => filter.family, onChange: (family) => change({ family }), hasNameOrder: true, whenEmpty: notRecorded,
  });
  const functionPanel = createFilterList("Function in the body or in use", {
    selected: () => filter.functionName, onChange: (functionName) => change({ functionName }), whenEmpty: notRecorded,
  });
  const listPanel = createPanel("Ingredients", {
    search: "Name or synonym", onSearch: (search) => change({ search }), className: "tall", order,
  });
  const card = element("div", { class: "card" });
  const sheet = createSheet(card, listPanel.node);
  container.append(element("div", { class: "picker-grid" },
    element("div", { class: "filters" }, familyPanel.node, functionPanel.node), listPanel.node, sheet.node));

  const filterBar = createFilterBar(container, {
    tags: () => [
      ...(picked.id() === null || pickedName === null ? [] : [{ label: pickedName, onRemove: release }]),
      ...choiceTags(filter.family, (family) => change({ family })),
      ...choiceTags(filter.functionName, (functionName) => change({ functionName })),
      ...(filter.onlyAllergens ? [{ label: "Linked to an allergen", onRemove: () => change({ onlyAllergens: false }) }] : []),
      ...(unmeasuredId !== null && unmeasuredId === cardId ? [{ label: "Foods without a certain amount", onRemove: showAmounts }] : []),
    ],
    onReset: () => {
      filter = noFilter();
      order.filterChanged();
      listPanel.clearSearch();
      showAmounts();
      release();
    },
  });

  function release() {
    picked.clear();
    return refreshList();
  }

  function showAmounts() {
    if (unmeasuredId === null)
      return;
    unmeasuredId = null;
    refreshCard();
  }

  function change(part) {
    filter = { ...filter, ...part };
    picked.filterChanged();
    order.filterChanged();
    return refreshList();
  }

  const refreshList = createRefresher({ load: async () => {
    const id = picked.id();
    if (id !== null && !await queries.passes({ ...filter, id }) && picked.exclude(id)) {
      filter = noFilter();
      order.filterChanged();
      listPanel.clearSearch();
    }
    // The picked ingredient narrows the other lists, but not its own.
    const narrowed = { ...filter, id: picked.id() };
    const [families, functions, found, pickedRow] = await Promise.all([
      queries.families(narrowed), queries.functions(narrowed), queries.list({ ...filter, id: null }, order.current()),
      narrowed.id === null ? null : queries.identity(narrowed.id),
    ]);
    if (pickedRow === undefined)
      throw new Error(`There is no ingredient number ${narrowed.id}.`);
    return { families, functions, found, pickedRow };
  }, render: renderList, onError });

  function renderList({ families, functions, found, pickedRow }) {
    const { rows } = found;
    order.render(found);
    pickedName = pickedRow?.substance_name ?? null;
    cardId = pickedRow?.substance_id ?? rows[0]?.substance_id ?? null;
    if (cardId !== requestedId) {
      requestedId = cardId;
      refreshCard();
    }
    familyPanel.render(treeChoices(families, filter.family));
    functionPanel.render(choicesByName(valueChoices(functions, filter.functionName, 0)));
    listPanel.render([
      element("div", { class: "chips" }, toggleChip("allergens", "Linked to an allergen", filter.onlyAllergens,
        () => change({ onlyAllergens: !filter.onlyAllergens }), allergenMark(true))),
      choiceList("Ingredients; the number is the number of foods with a recorded amount", withPicked(rows, pickedRow, "substance_id").map((row) => ({
        key: String(row.substance_id), label: row.substance_name, count: row.food_count, mark: allergenMark(row.is_allergen),
        isChosen: row.substance_id === pickedRow?.substance_id, onPick: () => pick(row.substance_id),
      }))),
    ], order.shownText(rows));
    filterBar.update();
  }

  async function pick(id) {
    picked.toggle(id);
    await keepingRowInPlace(listPanel.node, id, refreshList);
    if (picked.id() !== null)
      sheet.reveal();
  }

  const refreshCard = createRefresher({
    load: async () => {
      const id = cardId;
      const onlyUnmeasured = id === unmeasuredId;
      if (id === null)
        return { id };
      const identity = await queries.identity(id);
      if (!identity)
        throw new Error(`There is no ingredient number ${id}.`);
      const [synonyms, functionsOf, allergens, foods, zeroFoodCount, supplements, cosmetics, regulation, claims, separateRecords] = await Promise.all([
        queries.synonyms(id), queries.functionsOf(id), queries.allergensOf(id), queries.foods(id, onlyUnmeasured, sorting.foods.current()), queries.zeroFoodCount(id),
        queries.supplements(id, sorting.supplements.current()), queries.cosmetics(id, sorting.cosmetics.current()), queries.regulation(id),
        queries.claims(id), queries.separateRecords(id),
      ]);
      return { id, onlyUnmeasured, identity, protein: await queries.protein(identity), article: await queries.article(identity), picture: await pictureOfSource(database, identity), synonyms, functions: functionsOf, allergens, foods, zeroFoodCount, supplements, cosmetics, regulation, claims, separateRecords };
    },
    render: (data) => {
      if (data.id === null)
        return card.replaceChildren(note("Nothing matches these filters."));
      const { renderProducts } = renderIngredient(card, data, { queries, sorting, onError }, () => { unmeasuredId = data.onlyUnmeasured ? null : data.id; refreshCard(); });
      filterBar.update();
      if (data.id !== scrolledId)
        card.scrollTop = 0;
      scrolledId = data.id;
      // Read from a larger file, so the rest of the card does not wait for it.
      queries.products(data.id, sorting.products.current()).then((rows) => data.id === cardId && renderProducts(rows)).catch(onError);
    },
    onError,
  });

  return {
    filterBar: filterBar.node,
    show: async (id) => {
      if (id)
        picked.open(Number(id));
      await refreshList();
      if (id)
        sheet.reveal();
    },
  };
}
