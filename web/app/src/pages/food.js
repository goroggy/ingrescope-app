// The Food page. Wires the parts together: user action -> selection -> data of the panels -> views.
import { FOOD_TABLES, createFoodQueries } from "../data/foodQueries.js";
import { createExplorer } from "../model/explorer.js";
import { FOOD_DIMENSIONS, emptySelection, shownFromStart, toggleValue } from "../model/filters.js";
import { pathSelection } from "../model/selection.js";
import { DOUBTFUL, KINDS, STATUSES } from "../model/status.js";
import { createCompoundList } from "../view/compoundList.js";
import { element, note } from "../view/dom.js";
import { choiceTags, createFilterBar } from "../view/filterBar.js";
import { createNameOrder } from "../view/nameOrder.js";
import { createFoodFilters } from "../view/foodFilters.js";
import { createRefresher } from "../view/refresher.js";
import { createSorting } from "../view/sortedTable.js";
import { renderFoodCard, renderMeasurements, renderNotice, renderStatus, renderTiles } from "../view/results.js";

export const tables = (database) => [...FOOD_TABLES, ...(database.has("food_picture") ? ["food_picture"] : [])];

const layout = (compounds) => [
  element("div", { class: "food-grid" },
    element("section", { id: "food-filters", "aria-label": "Food filters" }),
    compounds,
    element("section", { id: "results", "aria-label": "Results" },
      element("div", { id: "notice", class: "panel", hidden: true }),
      element("div", { id: "tiles" }),
      element("div", { id: "status", class: "panel" }),
      element("div", { id: "measurements", class: "panel" })),
    element("aside", { id: "food-card", class: "panel", "aria-label": "Chosen food" })),
];

export async function create(container, { database, onError }) {
  let explorer;
  let selection = emptySelection();
  let compoundSearch = "";
  const measurementSorting = createSorting();

  const showAll = () => change({ status: new Set([...selection.status, ...STATUSES.map(({ key }) => key)]) });
  const whenEmpty = () => (STATUSES.every(({ key }) => selection.status.has(key))
    ? [note("Nothing matches.")]
    : [note("Nothing matches among the kinds of records that are switched on."),
      element("button", { type: "button", class: "chip", onclick: showAll }, "Include estimates and records without an amount")]);
  const compoundOrder = createNameOrder("Compounds", findCompounds, () => compoundList.showOthers());
  const compoundList = createCompoundList({
    whenEmpty, order: compoundOrder,
    selected: () => selection.substance,
    onChange: (substance) => change({ substance }),
    onToggleAllergen: (value) => change({ allergen: toggleValue(selection.allergen, value) }),
    onSearch: (text) => {
      compoundSearch = text;
      compoundOrder.filterChanged();
      findCompounds();
    },
  });
  container.append(...layout(compoundList.node));
  const filterBar = createFilterBar(container, {
    tags,
    onReset: () => {
      compoundSearch = "";
      compoundList.clearSearch();
      history.replaceState(null, "", "#/food"); // a food opened by a link is let go too
      change(emptySelection());
    },
  });

  const byId = (id) => container.querySelector(`#${id}`);
  const renderFoodFilters = createFoodFilters(byId("food-filters"), () => selection, (key, chosen) => change({ [key]: chosen }), whenEmpty);

  // Only the list of compounds, after a search or in another order.
  async function findCompounds() {
    const search = compoundSearch;
    const order = compoundOrder.current();
    try {
      const compounds = await explorer.searchCompounds(search, order);
      if (search === compoundSearch && order === compoundOrder.current())
        compoundList.renderRows(compounds);
    } catch (error) {
      onError(error);
    }
  }

  function change(part) {
    selection = { ...selection, ...part };
    compoundOrder.filterChanged();
    return refresh();
  }

  const refresh = createRefresher({
    load: () => explorer.load(selection, compoundSearch, compoundOrder.current(), measurementSorting.current()), render, onError,
  });

  function render(data) {
    renderFoodFilters(data);
    compoundList.render(data);
    if (data.compoundOrder !== compoundOrder.current())
      findCompounds(); // The order was changed while this was loaded.
    renderNotice(byId("notice"), data, showAll, () => change({ status: new Set([...selection.status, DOUBTFUL.key]) }));
    renderTiles(byId("tiles"), data);
    renderStatus(byId("status"), data, (key) => change({ status: toggleValue(selection.status, key) }));
    renderMeasurements(byId("measurements"), data, measurementSorting, onError);
    renderFoodCard(byId("food-card"), data);
    filterBar.update();
  }

  function tags() {
    return [
      ...FOOD_DIMENSIONS.flatMap(({ key }) => choiceTags(selection[key], (chosen) => change({ [key]: chosen }))),
      ...choiceTags(selection.substance, (substance) => change({ substance }), ({ name }) => name),
      ...[...selection.allergen].map((isAllergen) => ({
        label: isAllergen ? "Linked to an allergen" : "No link to an allergen", onRemove: () => change({ allergen: toggleValue(selection.allergen, isAllergen) }),
      })),
      // The kinds of records that were switched on or off by hand.
      ...KINDS.filter(({ key }) => selection.status.has(key) !== shownFromStart(key)).map(({ key, label }) => ({
        label: `${shownFromStart(key) ? "Without" : "With"}: ${label}`, onRemove: () => change({ status: toggleValue(selection.status, key) }),
      })),
    ];
  }

  explorer = await createExplorer(createFoodQueries(database.query), { hasPictures: database.has("food_picture") });
  await refresh();
  return {
    filterBar: filterBar.node,
    // "#/food/123" opens the page with that food chosen.
    show: async (foodId) => {
      if (foodId)
        await change({ ...emptySelection(), food: pathSelection([explorer.foodName(Number(foodId))]) });
    },
  };
}
