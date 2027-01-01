// All SQL of the Ingredient page.
import { claimsWithReferences } from "./claimQueries.js";
import { orderedList } from "./nameOrder.js";
import { LIST_LIMIT, articleOf, anyOf, pathCondition, proteinOf, searchConditions, textLiteral, whereClause } from "./sql.js";
import { amountKey, orderBy, textKey } from "./sorting.js";

export const INGREDIENT_TABLES = [
  "substance", "synonym", "substance_function", "occurrence", "food", "allergen", "substance_allergen",
  "source_reference", "doubt", "cosmetic", "cosmetic_regulation", "supplement", "separate_record",
  "protein_picture", "wikipedia_text", "health_claim", "health_claim_substance", "health_claim_reference",
];
const FAMILY_COLUMNS = ["chem_superclass", "chem_class", "chem_subclass"];
const PRODUCT_LIMIT = 100;

// What the tables of the card can be sorted by.
// The median is of the single values. Where a source gives only a range, its lower end takes that place in the order.
const MEDIAN_OR_LOWEST = "coalesce(median(quantity_value), min(lowest))";
const median = amountKey(MEDIAN_OR_LOWEST, "quantity_unit");
const lowest = amountKey("min(lowest)", "quantity_unit");
const SORTS = {
  foods: {
    food: textKey("food_name"), group: textKey("food_group"), basis: "min(occurrence.status)", median, unit: textKey("quantity_unit"),
    // A range is only shown where the values differ.
    range: { group: lowest.group, value: `CASE WHEN min(lowest) < max(highest) THEN ${lowest.value} END` },
    records: "count(*)", source: `min(${textKey("reference")})`,
  },
  products: {
    product: textKey("product_name"), brand: textKey("brands"), countries: textKey("countries"),
    ingredient: textKey("matched_ingredient"), share: "percent_estimate",
  },
  supplements: { name: textKey("label_name"), category: textKey("category"), products: "product_count" },
  cosmetics: { name: textKey("inci_name"), function: textKey("function_all"), status: textKey("status") },
};

// id: the picked ingredient, or null.
export function ingredientConditions({ search, family, functionName, onlyAllergens, id }) {
  const conditions = [id === null ? "is_ingredient" : `substance_id = ${id}`];
  const byName = searchConditions(search, ["substance_name", "common_name", "recorded_name"]);
  // The name of a vitamin's total also finds its compound, and the other way round.
  if (byName.length)
    conditions.push(`(${byName.join(" AND ")} OR substance_id IN (
      SELECT substance_id FROM synonym WHERE ${searchConditions(search, ["synonym"]).join(" AND ")}) OR substance_id IN (
      SELECT separate_record.substance_id FROM separate_record JOIN substance AS other ON other.substance_id = other_id
      WHERE ${searchConditions(search, ["other.substance_name"]).join(" AND ")}))`);
  if (family.size)
    conditions.push(`(${[...family.values()].map((path) => pathCondition(path, FAMILY_COLUMNS)).join(" OR ")})`);
  for (const isChosen of anyOf("function_name", functionName))
    conditions.push(`substance_id IN (SELECT substance_id FROM substance_function WHERE ${isChosen})`);
  if (onlyAllergens)
    conditions.push("is_allergen");
  return conditions;
}

export function createIngredientQueries({ query, link }) {
  return {
    // A facet leaves out its own filter, so its other choices stay visible.
    families: async (filter) => (await query(`
      SELECT chem_superclass, chem_class, chem_subclass, count(*) AS count
      FROM substance ${whereClause([...ingredientConditions({ ...filter, family: new Map() }), "chem_superclass IS NOT NULL"])} GROUP BY ALL`))
      .map((row) => ({ path: FAMILY_COLUMNS.map((column) => row[column]), count: row.count })),

    functions: (filter) => query(`
      SELECT function_name AS value, count(*) AS count FROM substance_function JOIN substance USING (substance_id)
      ${whereClause(ingredientConditions({ ...filter, functionName: new Map() }))}
      GROUP BY function_name ORDER BY function_name`),

    passes: async (filter) => (await query(`SELECT 1 FROM substance ${whereClause(ingredientConditions(filter))} LIMIT 1`)).length > 0,

    // Usually names that begin with the search come first, then the substances that most kinds of sources know.
    list: (filter, order) => orderedList(query, `
      SELECT substance_id, substance_name, name_key, is_allergen, food_count, supplement_product_count, cosmetic_count
      FROM substance ${whereClause(ingredientConditions(filter))}`, order, { name: "substance_name", usual: `
               lower(substance_name) = ${textLiteral(filter.search.toLowerCase())} DESC,
               substance_id IN (SELECT separate_record.substance_id FROM separate_record JOIN substance AS other ON other.substance_id = other_id
                                WHERE lower(other.substance_name) = ${textLiteral(filter.search.toLowerCase())}) DESC,
               starts_with(lower(substance_name), ${textLiteral(filter.search.toLowerCase())}) DESC,
               (food_count > 0)::INT + (supplement_product_count > 0)::INT + (cosmetic_count > 0)::INT DESC,
               food_count DESC, substance_name` }),

    identity: async (id) => (await query(`SELECT * FROM substance WHERE substance_id = ${id}`))[0],
    separateRecords: (id) => query(`
      SELECT other_id, other.substance_name AS other_name, other.food_count, is_other_total
      FROM separate_record JOIN substance AS other ON other.substance_id = other_id
      WHERE separate_record.substance_id = ${id} ORDER BY other_name`),
    article: (row) => articleOf(query, row),
    protein: (row) => proteinOf(query, row),
    synonyms: (id) => query(`SELECT synonym FROM synonym WHERE substance_id = ${id} ORDER BY length(synonym), synonym`),
    functionsOf: (id) => query(`SELECT function_name FROM substance_function WHERE substance_id = ${id} ORDER BY function_name`),
    allergensOf: (id) => query(`
      SELECT allergen_name, allergen_domain, legal_source
      FROM substance_allergen JOIN allergen USING (allergen_id) WHERE substance_id = ${id} ORDER BY allergen_name`),

    // Foods with a recorded amount, or else the foods without one: only reported, estimated, or with a doubtful record.
    // The two are separate lists, because either can be longer than what is shown.
    // Doubtful amounts never enter the median of the others: they get a row of their own.
    foods: async (id, onlyUnmeasured, sort) => {
      const measured = `SELECT food_id FROM occurrence WHERE substance_id = ${id} AND highest > 0 AND doubt IS NULL`;
      const rows = await query(`
      SELECT food_id, food_name, food_group, min(status)::VARCHAR AS status, quantity_unit, analysis_method, doubt, any_value(reason) AS doubt_reason,
             min(lowest) AS low, median(quantity_value) AS middle, max(highest) AS high, count(quantity_low) > 0 AS has_range, bool_or(is_dryness_unknown) AS is_dryness_unknown,
             bool_or(is_unit_doubtful) AS is_unit_doubtful, count(*) AS record_count, count(*) FILTER (highest = 0) AS zero_count, count(*) OVER () AS match_count,
             string_agg(DISTINCT reference_id::VARCHAR, ',') AS reference_ids
      FROM occurrence JOIN food USING (food_id) LEFT JOIN doubt USING (doubt)
           LEFT JOIN (SELECT reference_id, reference FROM source_reference) USING (reference_id)
      WHERE substance_id = ${id} AND ${onlyUnmeasured ? `NOT is_absent AND food_id NOT IN (${measured})` : `status = 'quantified' AND doubt IS NULL AND food_id IN (${measured})`}
      GROUP BY food_id, food_name, food_group, quantity_unit, analysis_method, doubt
      ${orderBy(sort, SORTS.foods, `quantity_unit IS NULL, doubt IS NOT NULL, sum(count(*)) OVER (PARTITION BY doubt IS NOT NULL, quantity_unit) DESC,
        quantity_unit, bool_or(is_unit_doubtful), ${MEDIAN_OR_LOWEST} DESC NULLS LAST, min(occurrence.status), food_name`)}
      LIMIT ${LIST_LIMIT}`);
      const idsOf = (row) => row.reference_ids?.split(",") ?? [];
      const ids = [...new Set(rows.flatMap(idsOf))];
      const references = ids.length ? await query(`SELECT * FROM source_reference WHERE reference_id IN (${ids.join(",")}) ORDER BY kind = 'publication' DESC, kind, reference`) : [];
      return rows.map((row) => {
        const own = new Set(idsOf(row));
        return { ...row, references: references.filter(({ reference_id: id }) => own.has(String(id))) };
      });
    },

    zeroFoodCount: async (id) => (await query(`
      SELECT count(DISTINCT food_id) AS count FROM occurrence WHERE substance_id = ${id} AND is_absent`))[0].count,

    // The file is sorted by substance and estimated share, so the first rows found are the ones wanted.
    products: async (id, sort) => {
      await link("off_product");
      return query(`
        SELECT code, product_name, brands, countries, matched_ingredient, percent_estimate ${sort === null ? "" : ", count(*) OVER () AS match_count"}
        FROM off_product WHERE substance_id = ${id} ${sort === null ? "" : orderBy(sort, SORTS.products, "product_name, code")} LIMIT ${PRODUCT_LIMIT}`);
    },

    supplements: (id, sort) => query(`
      SELECT supplement_id, label_name, category, product_count, count(*) OVER () AS match_count
      FROM supplement WHERE substance_id = ${id} ${orderBy(sort, SORTS.supplements, "product_count DESC, label_name")} LIMIT ${LIST_LIMIT}`),

    cosmetics: (id, sort) => query(`SELECT inci_name, function_all, status, is_same_substance FROM cosmetic WHERE substance_id = ${id} ${orderBy(sort, SORTS.cosmetics, "inci_name")}`),
    regulation: (id) => query(`SELECT * FROM cosmetic_regulation WHERE substance_id = ${id}`),

    claims: async (id) => claimsWithReferences(query, await query(`
      SELECT health_claim.*, relation FROM health_claim_substance JOIN health_claim USING (claim_code)
      WHERE substance_id = ${id} ORDER BY claim_status, claim_code`)),
  };
}
