// All SQL of the US Supplements page.
import { orderedList } from "./nameOrder.js";
import { LIST_LIMIT, anyOf, articleOf, proteinOf, searchConditions, sourcesIn, whereClause } from "./sql.js";
import { amountKey, orderBy, textKey } from "./sorting.js";

export const SUPPLEMENT_TABLES = ["supplement", "supplement_label", "supplement_dose", "substance", "protein_picture", "supplement_source", "plant_picture", "wikipedia_text"];

const PRODUCT_SORTS = {
  brand: textKey("brand_name"), product: textKey("product_name"), dose: amountKey("dose_quantity", "dose_unit"), unit: textKey("dose_unit"),
};

function labelConditions({ brand, product }) {
  return [
    ...anyOf("brand_name", brand),
    ...searchConditions(product, ["product_name"]),
  ];
}

// id: the picked ingredient, or null.
export function supplementConditions({ search, category, family, brand, product, id }) {
  const conditions = [...(id === null ? [] : [`supplement_id = ${id}`]), ...searchConditions(search, ["label_name"]), ...anyOf("category", category)];
  for (const isChosen of anyOf("chem_superclass", family))
    conditions.push(`substance_id IN (SELECT substance_id FROM substance WHERE ${isChosen})`);
  const onLabel = labelConditions({ brand, product });
  if (onLabel.length)
    conditions.push(`supplement_id IN (
      SELECT supplement_id FROM supplement_dose JOIN supplement_label USING (label_id) WHERE ${onLabel.join(" AND ")})`);
  return conditions;
}

// The labels that carry an ingredient which passes the other filters.
function brandConditions({ search, category, family, product, id }) {
  const none = new Map();
  const onIngredient = supplementConditions({ search, category, family, brand: none, product: "", id });
  return [
    ...labelConditions({ brand: none, product }),
    ...(onIngredient.length ? [`label_id IN (SELECT label_id FROM supplement_dose WHERE supplement_id IN (
      SELECT supplement_id FROM supplement WHERE ${onIngredient.join(" AND ")}))`] : []),
  ];
}

export const createSupplementQueries = ({ query }) => ({
  // A facet leaves out its own filter, so its other choices stay visible.
  categories: (filter) => query(`
    SELECT category AS value, count(*) AS count FROM supplement
    ${whereClause(supplementConditions({ ...filter, category: new Map() }))}
    GROUP BY category ORDER BY count DESC, category`),
  families: (filter) => query(`
    SELECT chem_superclass AS value, count(*) AS count
    FROM (SELECT * FROM supplement ${whereClause(supplementConditions({ ...filter, family: new Map() }))}) JOIN substance USING (substance_id)
    WHERE chem_superclass IS NOT NULL GROUP BY chem_superclass ORDER BY count DESC, chem_superclass`),
  brands: (filter, brandSearch, order) => orderedList(query, `
    SELECT brand_name AS value, name_key, count(*) AS count FROM supplement_label
    ${whereClause([...searchConditions(brandSearch, ["brand_name"]), ...brandConditions(filter)])}
    GROUP BY brand_name, name_key`, order, { name: "value", usual: "count DESC, value" }),

  passes: async (filter) => (await query(`SELECT 1 FROM supplement ${whereClause(supplementConditions(filter))} LIMIT 1`)).length > 0,

  // The number of products follows the filters on brand and product name.
  list: (filter, order) => {
    const onLabel = labelConditions(filter);
    const counted = onLabel.length === 0 ? "supplement" : `(SELECT * EXCLUDE (product_count) FROM supplement) JOIN (
      SELECT supplement_id, count(DISTINCT label_id) AS product_count
      FROM supplement_dose JOIN supplement_label USING (label_id) WHERE ${onLabel.join(" AND ")} GROUP BY supplement_id) USING (supplement_id)`;
    return orderedList(query, `
      SELECT supplement_id, label_name, name_key, product_count
      FROM ${counted} ${whereClause(supplementConditions(filter))}`, order, { name: "label_name", usual: "product_count DESC, label_name" });
  },

  protein: (row) => proteinOf(query, row),
  article: (row) => articleOf(query, row),
  // The plant or the material that the label names, if the name is linked to no substance with an article.
  sources: (id) => sourcesIn(query, "supplement_source", "supplement_id", id),
  detail: async (id) => (await query(`
    SELECT supplement.*, substance_name, common_name, chem_superclass, chem_class, pubchem_cid, wikipedia_article
    FROM supplement LEFT JOIN substance USING (substance_id) WHERE supplement_id = ${id}`))[0],

  products: (id, filter, sort) => query(`
    SELECT label_id, product_name, brand_name, dose_quantity, dose_unit, count(*) OVER () AS match_count
    FROM supplement_dose JOIN supplement_label USING (label_id)
    WHERE ${[`supplement_id = ${id}`, ...labelConditions(filter)].join(" AND ")}
    ${orderBy(sort, PRODUCT_SORTS, "brand_name, product_name, label_id, dose_quantity")} LIMIT ${LIST_LIMIT}`),
});
