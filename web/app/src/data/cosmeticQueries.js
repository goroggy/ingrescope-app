// All SQL of the EU Cosmetic Ingredients page.
import { orderedList } from "./nameOrder.js";
import { anyOf, articleOf, proteinOf, searchConditions, sourcesIn, textList, textLiteral, whereClause } from "./sql.js";
import { sortTerms, textKey } from "./sorting.js";

export const COSMETIC_TABLES = ["cosmetic", "cosmetic_source", "cosmetic_annex", "cosmetic_opinion", "cosmetic_opinion_ingredient", "substance", "allergen", "substance_allergen", "plant_picture", "protein_picture", "wikipedia_text"];

const percent = `try_cast(nullif(regexp_extract(replace(max_concentration, ',', '.'), '([0-9]+([.][0-9]+)?) *%', 1), '') AS DOUBLE)`;
const SORTS = {
  name: textKey("inci_name"), englishName: textKey("english_name"), function: textKey("function_all"), status: textKey("status"),
  // By the first percentage in the text; limits without one come after those, by their text.
  limit: { isMissing: "max_concentration IS NULL", group: `${percent} IS NULL`, value: percent, text: textKey("max_concentration") },
  // A substance that is only related is not named in the list.
  substance: `CASE WHEN is_same_substance THEN ${textKey("substance_name")} END`,
};

// id: the picked ingredient, or null.
export function cosmeticConditions({ search, functionName, status, onlyAllergens, onlyWithOpinion, id }) {
  return [
    ...(id === null ? [] : [`cosmetic_ingredient_id = ${id}`]),
    ...searchConditions(search, ["inci_name", "english_name", "cas_rn", "organism_synonym", "made_from"]),
    ...(functionName.size ? [`list_has_any(string_split(function_all, ', '), [${textList(functionName.values())}])`] : []),
    // An ingredient may stand in several annexes; one without any has only the status that says so.
    ...(status.size ? [`(${anyOf("status", status)[0]} OR cosmetic_ingredient_id IN (SELECT cosmetic_ingredient_id FROM cosmetic_annex WHERE ${anyOf("status", status)[0]}))`] : []),
    ...(onlyAllergens ? ["is_allergen"] : []),
    ...(onlyWithOpinion ? ["cosmetic_ingredient_id IN (SELECT cosmetic_ingredient_id FROM cosmetic_opinion_ingredient)"] : []),
  ];
}

// A facet leaves out its own filter, so its other choices stay visible.
export const createCosmeticQueries = ({ query }) => ({
  statuses: (filter) => query(`
    SELECT coalesce(cosmetic_annex.status, cosmetic.status) AS value, count(DISTINCT cosmetic_ingredient_id) AS count
    FROM (SELECT cosmetic_ingredient_id, status FROM cosmetic ${whereClause(cosmeticConditions({ ...filter, status: new Map() }))}) AS cosmetic
         LEFT JOIN cosmetic_annex USING (cosmetic_ingredient_id)
    GROUP BY ALL ORDER BY count DESC`),

  functions: (filter) => query(`
    SELECT value, count(*) AS count
    FROM (SELECT unnest(string_split(function_all, ', ')) AS value FROM cosmetic
          ${whereClause(cosmeticConditions({ ...filter, functionName: new Map() }))})
    GROUP BY value ORDER BY count DESC, value`),

  passes: async (filter) => (await query(`SELECT 1 FROM cosmetic ${whereClause(cosmeticConditions(filter))} LIMIT 1`)).length > 0,

  // sort: from a heading of the table; the A–Z order takes its place.
  list: (filter, sort, order) => orderedList(query, `
    SELECT cosmetic_ingredient_id, inci_name, name_key, function_all, status, restriction_note, max_concentration, ec_no,
           is_allergen, allergen_basis, substance_id, substance_name, common_name, is_same_substance, formula_cid, picture_food_id, picture_plant_file, cosmetic.protein_pdb_id,
           cas_rn, cosing_id, english_name, organism, organism_synonym, family, wikipedia_article, made_from
    FROM cosmetic LEFT JOIN (SELECT substance_id, substance_name, common_name FROM substance) USING (substance_id)
    ${whereClause(cosmeticConditions(filter))}`, order, {
    name: "inci_name",
    usual: sortTerms(sort, SORTS, `starts_with(lower(inci_name), ${textLiteral(filter.search.toLowerCase())}) DESC, substance_id IS NULL, inci_name`),
  }),

  picture: async (foodId) => (await query(`SELECT * FROM food_picture WHERE food_id = ${foodId}`))[0],
  plate: async (file) => (await query(`SELECT * FROM plant_picture WHERE file = ${textLiteral(file)}`))[0],
  article: (row) => articleOf(query, row),
  protein: (row) => proteinOf(query, row),
  // What a derivative or a mixture is made from, with the article about each.
  sources: (ingredientId) => sourcesIn(query, "cosmetic_source", "cosmetic_ingredient_id", ingredientId),
  // Newest first.
  opinions: (ingredientId) => query(`
    SELECT cosmetic_opinion.*, relation FROM cosmetic_opinion_ingredient JOIN cosmetic_opinion USING (opinion_id)
    WHERE cosmetic_ingredient_id = ${ingredientId} ORDER BY adopted_on DESC NULLS LAST, opinion_id DESC`),
  // The names of the allergens its substance is linked to; empty where only the annex entry says it.
  allergensOf: async (row) => (row.is_allergen && row.substance_id !== null ? (await query(`
    SELECT DISTINCT allergen_name FROM substance_allergen JOIN allergen USING (allergen_id)
    WHERE substance_id = ${row.substance_id} ORDER BY allergen_name`)).map((found) => found.allergen_name) : []),

  annexes: (ingredientId) => query(`SELECT * FROM cosmetic_annex WHERE cosmetic_ingredient_id = ${ingredientId} ORDER BY position`),
});
