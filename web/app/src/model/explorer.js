// Turns the current selection into the data of every panel. Knows the queries, not the DOM.
import { STATUSES } from "./status.js";
import { foodsPassing, hasFoodFilter } from "./filters.js";

export async function createExplorer(queries, { hasPictures }) {
  const foods = await queries.foods();

  // The status, allergen and compound panels leave out their own filter, so their other choices stay visible.
  // compoundOrder: of the list of compounds. measurementSort: what the table of the records is sorted by.
  async function load(selection, compoundSearch, compoundOrder, measurementSort) {
    const statuses = [...selection.status];
    const allergen = [...selection.allergen];
    const substanceIds = [...selection.substance.values()].map(({ id }) => id);

    const reachableIds = new Set(await queries.foodIdsWithOccurrences({ statuses, allergen, substanceIds }));
    const reachableFoods = foods.filter((food) => reachableIds.has(food.food_id));
    const selectedFoods = foodsPassing(reachableFoods, selection);
    const foodIds = hasFoodFilter(selection) ? selectedFoods.map((food) => food.food_id) : null;

    // The compound list ignores the chosen compounds, so it needs the foods that pass without them.
    const matchingFoods = foodsPassing(foods, selection);
    const listFoodIds = hasFoodFilter(selection) ? matchingFoods.map((food) => food.food_id) : null;
    // One chosen food is described even if it has no record of the kinds shown.
    const describedFoods = selectedFoods.length || matchingFoods.length !== 1 ? selectedFoods : matchingFoods;
    const loadMeasurements = (sort) => queries.measurements({ foodIds, substanceIds, statuses, allergen }, sort);
    await queries.materializeCompounds({ foodIds: listFoodIds, statuses, allergen });
    const [compounds, totals, statusCounts, allergenCounts, measurements, foodAllergens, picture, article] =
      await Promise.all([
        queries.compounds(compoundSearch, compoundOrder),
        queries.totals(substanceIds),
        queries.statusCounts({ foodIds: listFoodIds, substanceIds, allergen }),
        queries.allergenCounts({ foodIds: listFoodIds, substanceIds, statuses }),
        loadMeasurements(measurementSort),
        queries.foodAllergens(describedFoods.map((food) => food.food_id)),
        hasPictures && describedFoods.length === 1 ? queries.picture(describedFoods[0].food_id) : undefined,
        describedFoods.length === 1 ? queries.article(describedFoods[0]) : undefined,
      ]);
    // Zeros and doubtful amounts are named on their own, not among the rest that can be shown.
    const otherCounts = statusCounts.filter(({ status }) => STATUSES.some(({ key }) => key === status) && !selection.status.has(status));
    return {
      selection, reachableFoods, selectedFoods, describedFoods, otherCounts, compounds, compoundOrder, totals, statusCounts, allergenCounts,
      measurements, foodAllergens, picture, article, loadMeasurements,
    };
  }

  return {
    load,
    searchCompounds: queries.compounds,
    foodName: (foodId) => {
      const food = foods.find((row) => row.food_id === foodId);
      if (!food)
        throw new Error(`There is no food number ${foodId}.`);
      return food.food_name;
    },
  };
}
