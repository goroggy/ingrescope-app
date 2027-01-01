// All SQL of the Allergens page.
import { orderBy, textKey } from "./sorting.js";
import { articleOf } from "./sql.js";

const FOOD_SORTS = { food: textKey("food_name"), group: textKey("food_group"), species: textKey("scientific_name") };
const SUBSTANCE_SORTS = {
  substance: textKey("substance_name"), class: textKey("chem_class"), foods: "food_count", supplements: "supplement_product_count", cosmetics: "cosmetic_count",
};

export const ALLERGEN_TABLES = ["allergen", "food_allergen", "substance_allergen", "substance", "food", "plant_picture", "wikipedia_text"];

export const createAllergenQueries = ({ query }) => ({
  allergens: () => query(`
    SELECT allergen.*, (SELECT count(*) FROM food_allergen WHERE food_allergen.allergen_id = allergen.allergen_id) AS food_count,
           (SELECT count(*) FROM substance_allergen WHERE substance_allergen.allergen_id = allergen.allergen_id) AS substance_count
    FROM allergen ORDER BY allergen_name`),
  article: (allergen) => articleOf(query, allergen),
  foods: (id, sort) => query(`
    SELECT food_id, food_name, food_group, scientific_name FROM food_allergen JOIN food USING (food_id)
    WHERE allergen_id = ${id} ${orderBy(sort, FOOD_SORTS, "food_name")}`),
  substances: (id, sort) => query(`
    SELECT substance_id, substance_name, chem_class, food_count, supplement_product_count, cosmetic_count
    FROM substance_allergen JOIN substance USING (substance_id)
    WHERE allergen_id = ${id} ${orderBy(sort, SUBSTANCE_SORTS, "substance_name")}`),
});
