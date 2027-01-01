import assert from "node:assert/strict";
import { test } from "node:test";
import { FOOD_DIMENSIONS, dimensionTree, emptySelection, foodsPassing } from "../src/model/filters.js";
import { pathSelection, pick } from "../src/model/selection.js";
import { occurrenceWhere } from "../src/data/foodQueries.js";
import { searchConditions, searchWords } from "../src/data/sql.js";
import { assignSlugs, slugOf } from "../textpages/slugs.js";

test("the address of a text page comes from the name, and two pages never share one", () => {
  assert.deepEqual(["Watercress", "β-Carotene", "Crème fraîche", "6''-Acetyldaidzin", "18:1 (cis)"].map(slugOf), ["watercress", "beta-carotene", "creme-fraiche", "6-acetyldaidzin", "18-1-cis"]);
  const rows = [[1, "(+)-Limonene"], [2, "(-)-Limonene"], [3, "Borneol"], [4, "(-)"]].map(([id, name]) => ({ id, name }));
  assert.deepEqual([...assignSlugs(rows, "id", "name").values()], ["limonene-1", "limonene-2", "borneol", "4"]);
});

test("a hyphen parts the words of a search, but not a CAS number", () => {
  assert.deepEqual(searchWords(" Fructose-1-phosphate  acid"), ["fructose", "1", "phosphate", "acid"]);
  assert.deepEqual(searchWords("50-81-7"), ["50-81-7"]);
  assert.deepEqual(searchWords("(-)-Morphine"), ["morphine"]);
  assert.deepEqual(searchWords("(-)"), ["(-)"]);
});

test("a Greek letter and its name find each other", () => {
  assert.deepEqual(searchConditions("α-carotene", ["name"]),
    ["(contains(lower(name), 'α') OR contains(lower(name), 'alpha'))", "(contains(lower(name), 'carotene'))"]);
  assert.deepEqual(searchConditions("beta", ["name"]), ["(contains(lower(name), 'beta') OR contains(lower(name), 'β'))"]);
});

const food = (name, group, phylum, className, order) => ({
  food_name: name, food_group: group, taxon_phylum: phylum, taxon_class: className, taxon_order: order,
  taxon_family: null, taxon_genus: null,
});
const foods = [
  food("Milk", "Dairy", "Chordata", "Mammalia", "Artiodactyla"),
  food("Shark", "Aquatic foods", "Chordata", null, "Squaliformes"),
  food("Wheat", "Cereals", "Streptophyta", "Magnoliopsida", "Poales"),
  food("Water", null, null, null, null),
];
const names = (rows) => rows.map((row) => row.food_name);
const choose = (key, ...paths) => ({
  ...emptySelection(),
  [key]: pathSelection(...paths),
});

test("no selection keeps every food", () => assert.equal(foodsPassing(foods, emptySelection()).length, foods.length));

test("choices of one filter widen, different filters narrow", () => {
  const selection = choose("foodGroup", ["Dairy"], ["Cereals"]);
  assert.deepEqual(names(foodsPassing(foods, selection)), ["Milk", "Wheat"]);
  selection.taxonLatin = pathSelection(["Chordata"]);
  assert.deepEqual(names(foodsPassing(foods, selection)), ["Milk"]);
  assert.deepEqual(names(foodsPassing(foods, selection, "foodGroup")), ["Milk", "Shark"]);
});

test("a plain pick replaces, an adding pick adds or removes", () => {
  const keys = (selected) => [...selected.keys()];
  const milk = pick(new Map(), "milk", "Milk", false);
  assert.deepEqual(keys(milk), ["milk"]);
  assert.deepEqual(keys(pick(milk, "egg", "Egg", false)), ["egg"]);
  assert.deepEqual(keys(pick(milk, "milk", "Milk", false)), []);
  const both = pick(milk, "egg", "Egg", true);
  assert.deepEqual(keys(both), ["milk", "egg"]);
  assert.deepEqual(keys(pick(both, "milk", "Milk", true)), ["egg"]);
  assert.deepEqual(keys(pick(both, "milk", "Milk", false)), ["milk"]);
  assert.deepEqual(keys(milk), ["milk"], "the earlier selection stays as it was");
});

test("only amounts without a doubt are shown at first, and nothing if every kind is switched off", () => {
  assert.equal(occurrenceWhere({ statuses: [...emptySelection().status] }), "WHERE kind IN ('quantified')");
  assert.equal(occurrenceWhere({ statuses: [] }), "WHERE false");
});

test("a missing middle taxon level neither hides the food nor merges branches", () => {
  const tree = dimensionTree(foods, FOOD_DIMENSIONS.find(({ key }) => key === "taxonLatin"));
  const chordates = tree.find((node) => node.label === "Chordata");
  assert.equal(chordates.foodCount, 2);
  const sharks = chordates.children.find((node) => node.label === "Squaliformes");
  assert.deepEqual(names(foodsPassing(foods, choose("taxonLatin", sharks.path))), ["Shark"]);
});

test("an empty food list matches nothing, a missing one matches everything", () => {
  assert.equal(occurrenceWhere({ foodIds: [] }), "WHERE false");
  assert.equal(occurrenceWhere({ foodIds: null }), "");
});
