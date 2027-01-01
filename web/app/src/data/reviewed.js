// What was decided by reading the names: what the app leaves out of its lists or calls by another name. The data files stay as they are.
import { FATTY_ACIDS } from "../model/fattyAcids.js";
import MASS_BALANCE from "../model/massBalance.json" with { type: "json" };
import NOT_INGREDIENTS from "../model/notIngredients.json" with { type: "json" };
import OLD_NAMES from "../model/oldNames.json" with { type: "json" };
import { textList, textLiteral } from "./sql.js";

// "Calories", measured values, places and headings of a label stand among the ingredient names of the source, but name no ingredient.
const LEFT_OUT_LABELS = Object.values(NOT_INGREDIENTS.labelNames).flat();
// Energy keeps its records on the page of a food, where it is a useful value. It is in no list and no number of substances.
export const LEFT_OUT_SUBSTANCES = NOT_INGREDIENTS.substances;

// "Chamomilla vulgaris" is Matricaria chamomilla: the text and the picture under the name in use also belong to the old one.
const orNull = (value) => (value === null ? "NULL" : typeof value === "number" ? String(value) : textLiteral(value));
const OLD_NAME_ROWS = Object.entries(OLD_NAMES).map(([old, value]) => `(${[old, value.organism_synonym, value.wikipedia_article,
  value.picture_food_id, value.picture_plant_file, value.english_name].map(orNull).join(", ")})`).join(", ");
const OLD_NAME_COLUMNS = "old_name, name_in_use, article, food_id, plant_file, english";
const withNamesInUse = (file, isCosmetic) => {
  const hasNoPicture = `picture_food_id IS NULL AND picture_plant_file IS NULL${isCosmetic ? " AND formula_cid IS NULL" : ""}`;
  return `(SELECT * EXCLUDE (${OLD_NAME_COLUMNS}) REPLACE (
    coalesce(wikipedia_article, article) AS wikipedia_article,
    CASE WHEN ${hasNoPicture} THEN food_id::INTEGER ELSE picture_food_id END AS picture_food_id,
    CASE WHEN ${hasNoPicture} THEN plant_file ELSE picture_plant_file END AS picture_plant_file
    ${isCosmetic ? ", coalesce(organism_synonym, name_in_use) AS organism_synonym, coalesce(english_name, english) AS english_name" : ""})
    FROM ${file} LEFT JOIN (VALUES ${OLD_NAME_ROWS}) AS old_names(${OLD_NAME_COLUMNS}) ON organism = old_name)`;
};

// Sources whose main components weigh more than the food itself: review/mass_balance.py finds them. Their amounts are doubtful, for a reason
// that the published data files do not know yet.
const UNSTATED_BASIS = "sum_impossible_dryness";
const TOO_MUCH = "sum_impossible";
const SUM_DOUBTS = [
  [UNSTATED_BASIS, `The amounts that Dr. Duke's database gives here for water, protein, fat, carbohydrate and ash do not fit into 100 g of the fresh food: some are of dried material, and the source does not say which.`],
  [TOO_MUCH, `The water, protein, fat, carbohydrate and ash of this source add up to more than ${MASS_BALANCE.mostGrams} g in 100 g, so at least one of them is wrong.`],
];
const sourceRows = [
  ...MASS_BALANCE.allAmountsOf.map(([food, reference]) => `(${food}, ${reference}, '${UNSTATED_BASIS}', false)`),
  ...MASS_BALANCE.mainComponentsOf.map(([food, reference]) => `(${food}, ${reference}, '${TOO_MUCH}', false)`),
  ...MASS_BALANCE.basisUnstated.map(([food, reference]) => `(${food}, ${reference}, NULL, true)`),
];
const values = (rows, columns) => `(SELECT * FROM (VALUES ${rows.join(", ")}) AS listed(${columns}))`;
const withSumDoubts = (file) => (sourceRows.length === 0 ? file : `(SELECT file.* REPLACE (
    CASE WHEN doubt IS NULL AND coalesce(quantity_value, quantity_high) > 0
      AND (sum_doubt = '${UNSTATED_BASIS}' OR (quantity_unit = 'mg/100 g' AND substance_id IN (${MASS_BALANCE.mainComponents.join(", ")}))) THEN sum_doubt ELSE doubt END AS doubt,
    is_dryness_unknown OR (coalesce(is_basis_unstated, false) AND coalesce(quantity_value > 0, false)) AS is_dryness_unknown)
  FROM ${file} AS file LEFT JOIN ${values(sourceRows, "listed_food, listed_reference, sum_doubt, is_basis_unstated")} AS listed
    ON food_id = listed_food AND reference_id = listed_reference)`);
// How many foods have a certain amount of a substance changes with them.
const countRows = MASS_BALANCE.foodCounts.map((row) => `(${row.join(", ")})`);
const withFoodCounts = (file) => (countRows.length === 0 ? file : `(SELECT file.* REPLACE (
    coalesce(certain, food_count) AS food_count, coalesce(uncertain, unmeasured_food_count) AS unmeasured_food_count)
  FROM ${file} AS file LEFT JOIN ${values(countRows, "listed_substance, certain, uncertain")} AS listed ON substance_id = listed_substance)`);

const READ = {
  occurrence: withSumDoubts,
  doubt: (file) => `(SELECT doubt, reason FROM ${file} UNION ALL VALUES ${SUM_DOUBTS.map((row) => `(${row.map(textLiteral).join(", ")})`).join(", ")})`,
  cosmetic: (file) => withNamesInUse(file, true),
  cosmetic_source: (file) => withNamesInUse(file, false),
  supplement_source: (file) => withNamesInUse(file, false),
  supplement: (file) => `(SELECT * FROM ${file} WHERE label_name NOT IN (${textList(LEFT_OUT_LABELS)}))`,
  // recorded_name: the name in the source where the app shows another one, or else null.
  substance: (file) => `(SELECT * REPLACE (CASE substance_name ${FATTY_ACIDS.map(({ recordedName, name }) =>
    `WHEN ${textLiteral(recordedName)} THEN ${textLiteral(name)}`).join(" ")} ELSE substance_name END AS substance_name),
    CASE WHEN substance_name IN (${textList(FATTY_ACIDS.map(({ recordedName }) => recordedName))}) THEN substance_name END AS recorded_name,
    substance_name NOT IN (${textList(LEFT_OUT_SUBSTANCES)}) AS is_ingredient FROM ${withFoodCounts(file)})`,
};

// What a table is made from. file: the SQL that reads the file of the table.
export const reviewed = (table, file) => (table in READ ? READ[table](file) : file);
