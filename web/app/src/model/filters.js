// Filter state and the rules that decide which foods pass. No SQL and no DOM here.
import { FIRST_KINDS } from "./status.js";
import { pathKey } from "./selection.js";

const TAXON_RANKS = ["taxon_phylum", "taxon_class", "taxon_order", "taxon_family", "taxon_genus"];

// Every filter that describes the food itself. A dimension with several columns is a hierarchy.
export const FOOD_DIMENSIONS = [
  { key: "foodGroup", label: "Food group", columns: ["food_group"] },
  { key: "foodSubgroup", label: "Food subgroup", columns: ["food_subgroup"] },
  { key: "food", label: "Food", columns: ["food_name"], isFoodItself: true },
  { key: "taxonLatin", label: "Taxon (Latin)", columns: TAXON_RANKS },
  { key: "taxonEnglish", label: "Taxon (English)", columns: TAXON_RANKS.map((rank) => `${rank}_english_name`) },
  { key: "speciesLatin", label: "Species (Latin)", columns: ["scientific_name"] },
  { key: "speciesEnglish", label: "Species (English)", columns: ["english_common_name"] },
];

// A food filter holds paths from the top level; a missing middle level stays null in the path.
export function emptySelection() {
  return {
    ...Object.fromEntries(FOOD_DIMENSIONS.map(({ key }) => [key, new Map()])),
    status: new Set(FIRST_KINDS), // the kinds of records shown; none means that nothing is shown
    allergen: new Set(),
    substance: new Map(),
  };
}

export const shownFromStart = (kind) => FIRST_KINDS.includes(kind);

export function toggleValue(selected, value) {
  const next = new Set(selected);
  if (!next.delete(value))
    next.add(value);
  return next;
}

function passes(food, dimension, selected) {
  return [...selected.values()].some((path) =>
    path.every((value, level) => food[dimension.columns[level]] === value));
}

export const hasFoodFilter = (selection) => FOOD_DIMENSIONS.some(({ key }) => selection[key].size > 0);

export function foodsPassing(foods, selection, exceptKey = null) {
  const active = FOOD_DIMENSIONS.filter(({ key }) => key !== exceptKey && selection[key].size);
  return foods.filter((food) => active.every((dimension) => passes(food, dimension, selection[dimension.key])));
}

// The choices of one dimension as a tree with food counts; a flat dimension is a tree of depth one.
export function dimensionTree(foods, dimension) {
  const root = { children: new Map() };
  for (const food of foods) {
    let node = root;
    const path = [];
    for (const column of dimension.columns) {
      const value = food[column];
      path.push(value);
      if (value === null)
        continue;
      const key = pathKey(path);
      if (!node.children.has(key))
        node.children.set(key, { key, path: [...path], label: value, foodCount: 0, children: new Map() });
      node = node.children.get(key);
      node.foodCount += 1;
    }
  }
  return sortedChildren(root);
}

function sortedChildren(node) {
  return [...node.children.values()]
    .sort((left, right) => left.label.localeCompare(right.label, "en"))
    .map((child) => ({ ...child, children: sortedChildren(child) }));
}
