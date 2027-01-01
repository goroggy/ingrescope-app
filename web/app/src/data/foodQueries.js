// All SQL of the Food page. Takes plain filter values, returns plain rows.
import { orderedList } from "./nameOrder.js";
import { LIST_LIMIT, articleOf, searchConditions, textList, whereClause } from "./sql.js";
import { amountKey, orderBy, textKey } from "./sorting.js";

export const FOOD_TABLES = ["occurrence", "food", "substance", "food_allergen", "source_reference", "doubt", "wikipedia_text"];
// Equal records are shown as one row with a count. Grouping all 5.5 million would be slow, so only the
// first records in display order are grouped; they are far more than the rows shown.
const GROUPING_LIMIT = 20_000;

// The columns that can be sorted by. A range counts by its lower end, so that an uncertain upper end does not lead the list. The number of records is counted later, so it has no expression here.
const MEASUREMENT_SORTS = {
  compound: textKey("substance_name"), amount: amountKey("lowest", "quantity_unit"), source: textKey("reference"),
  basis: "status", food: textKey("food_name"), species: textKey("taxon_name"),
};
// Equal records differ in none of these, so in this order they stand together.
const GROUP_ORDER = "status, food_id, substance_id, lowest DESC, highest, quantity_unit, analysis_method, reference_id, doubt, is_unit_doubtful";

const idCondition = (column, ids) => (ids.length ? `${column} IN (${ids.join(",")})` : "false");
const ofSubstances = (substanceIds) => whereClause(substanceIds.length ? [idCondition("substance_id", substanceIds)] : []);

// foodIds and statuses: null means no filter; an empty list means that nothing passes.
export function occurrenceWhere({ foodIds = null, statuses = null, allergen = [], substanceIds = [] }) {
  const conditions = [];
  if (statuses)
    conditions.push(statuses.length ? `kind IN (${textList(statuses)})` : "false");
  if (foodIds)
    conditions.push(idCondition("food_id", foodIds));
  if (allergen.length)
    conditions.push(`substance_id IN (SELECT substance_id FROM substance WHERE is_allergen IN (${allergen.join(",")}))`);
  if (substanceIds.length)
    conditions.push(idCondition("substance_id", substanceIds));
  return whereClause(conditions);
}

export function createFoodQueries(query) {
  return {
    // A food without any record is in no list, but the allergens lead to its page.
    foods: () => query("SELECT * FROM food"),

    foodIdsWithOccurrences: async (filter) =>
      (await query(`SELECT DISTINCT food_id FROM occurrence ${occurrenceWhere(filter)}`)).map((row) => row.food_id),

    // One scan of the occurrences; the compound list and the totals read its result.
    materializeCompounds: (filter) => query(`
      CREATE OR REPLACE TEMP TABLE compound_hit AS
      SELECT substance_id, count(*) AS record_count, count(lowest) AS quantified_count,
             min(status) AS best_status
      FROM occurrence ${occurrenceWhere(filter)}
      GROUP BY substance_id`),

    compounds: (search, order) => orderedList(query, `
      SELECT substance_id, substance_name, name_key, is_allergen, record_count, quantified_count,
             best_status::VARCHAR AS best_status, compound_hit.best_status AS status_rank
      FROM compound_hit JOIN substance USING (substance_id)
      ${whereClause(["is_ingredient", ...searchConditions(search, ["substance_name", "recorded_name"])])}`, order, { name: "substance_name", usual: "quantified_count DESC, status_rank, record_count DESC, substance_name" }),

    // A value that is no substance, such as energy, has records but is not counted as a compound.
    totals: async (substanceIds) =>
      (await query(`
        SELECT count(*) FILTER (is_ingredient) AS compound_count, coalesce(sum(record_count), 0)::DOUBLE AS record_count
        FROM compound_hit JOIN substance USING (substance_id) ${ofSubstances(substanceIds)}`))[0],

    statusCounts: (filter) => query(`
      SELECT kind::VARCHAR AS status, count(*) AS record_count
      FROM occurrence ${occurrenceWhere(filter)}
      GROUP BY ALL`),

    allergenCounts: (filter) => query(`
      SELECT is_allergen, count(*) AS compound_count
      FROM (SELECT DISTINCT substance_id FROM occurrence ${occurrenceWhere(filter)}) JOIN substance USING (substance_id)
      WHERE is_ingredient GROUP BY is_allergen`),

    measurements: async (filter, sort) => {
      const isByCount = sort?.key === "records";
      const found = `(SELECT * FROM occurrence ${occurrenceWhere(filter)})`;
      const named = sort === null || isByCount ? found : `(
        SELECT found.*, substance_name, food_name, coalesce(english_common_name, scientific_name) AS taxon_name, reference
        FROM ${found} AS found JOIN substance USING (substance_id) JOIN food USING (food_id)
             LEFT JOIN (SELECT reference_id, reference FROM source_reference) USING (reference_id))`;
      const orderOfRecords = orderBy(isByCount ? null : sort, MEASUREMENT_SORTS,
        sort === null || isByCount ? GROUP_ORDER : `status, food_name, substance_name, ${GROUP_ORDER}`);
      const rows = await query(`
      WITH first_records AS (
        SELECT status, food_id, substance_id, lowest, highest, quantity_unit, analysis_method, is_unit_doubtful, is_dryness_unknown, reference_id, doubt,
               ${sort === null || isByCount ? "0" : `row_number() OVER (${orderOfRecords})`} AS record_place
        FROM ${isByCount ? named : `(SELECT * FROM ${named} ${orderOfRecords} LIMIT ${GROUPING_LIMIT})`}
      ), top_rows AS (
        SELECT * EXCLUDE (record_place), count(*) AS record_count, min(record_place) AS first_place
        FROM first_records
        GROUP BY ALL
        ORDER BY ${isByCount ? `record_count ${sort.isDescending ? "DESC" : "ASC"}` : "first_place"}, ${GROUP_ORDER}
        LIMIT ${LIST_LIMIT}
      )
      SELECT top_rows.substance_id, substance_name, is_ingredient, is_allergen, food_name, coalesce(english_common_name, scientific_name) AS taxon_name,
             top_rows.status::VARCHAR AS status, lowest, highest, quantity_unit, analysis_method, is_unit_doubtful, is_dryness_unknown,
             top_rows.record_count, row_number() OVER (ORDER BY first_place, ${GROUP_ORDER}) AS place, kind, reference, url, doi_url, doubt, reason AS doubt_reason
      FROM top_rows JOIN substance USING (substance_id) JOIN food USING (food_id) LEFT JOIN source_reference USING (reference_id)
           LEFT JOIN doubt USING (doubt)
      ORDER BY ${isByCount ? `record_count ${sort.isDescending ? "DESC" : "ASC"},` : "first_place,"}
               top_rows.status, food_name, substance_name, lowest DESC`);
      // The grouping limit may have cut the last group short; leave out a row whose count is not certain.
      const recordCount = rows.reduce((sum, row) => sum + row.record_count, 0);
      return !isByCount && recordCount === GROUPING_LIMIT ? rows.filter((row) => row.place < rows.length) : rows;
    },

    foodAllergens: (foodIds) => query(`
      SELECT allergen_name, count(DISTINCT food_id) AS food_count
      FROM food_allergen WHERE ${idCondition("food_id", foodIds)}
      GROUP BY allergen_name ORDER BY allergen_name`),

    article: (food) => articleOf(query, food),
    picture: async (foodId) => (await query(`SELECT * FROM food_picture WHERE food_id = ${foodId}`))[0],
  };
}
