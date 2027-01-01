// The A–Z order of the long lists, and how they grow. A list shows its first rows; scrolling down asks for more, and in A–Z order
// a letter jumps to its names, so every row of a list can be reached.
import { LIST_LIMIT } from "./sql.js";

// How a list starts: in its usual order, from the top. from: the letter to start at, or null.
export const USUAL_ORDER = { isByName: false, from: null, limit: LIST_LIMIT };
// Stands before a name without any letter, such as "18:4": it sorts behind z.
export const NO_LETTER = "~";

const GREEK = "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi";
// What the indexes of chemical names pass over: numbers, signs and places such as 3b-, (2E)-, N-, L-, cis- and alpha-.
// "L-Lysine" stands under L of lysine, "1,2-Hexanediol" under H. A letter that is no such sign stays: "B-Complex", "E. coli".
const CHEMICAL_SIGNS = [
  "[^a-z]+[a-hz][0-9''*]*[-,;)]", "[0-9]+ ?(mg|mcg|ppm) ", "[^a-z]+",
  `(${GREEK}|cis|trans|all-trans|threo|erythro|meso|ent|sec|tert|rac|dl|ld|[dhlnosmpr])[0-9''*]*[-,;()]`, "[ez][0-9''*]*[,)]",
].join("|");
const SIGNS = "[^a-z0-9]+";

function keyOf(column, passedOver) {
  const plain = `strip_accents(lower(${column}))`;
  const key = `coalesce(nullif(regexp_replace(${plain}, '^(${passedOver})+', ''), ''), ${plain})`;
  // What is left of "20:2 n-6 c,c" or "P-5-P" is no name, so these stay whole.
  const name = `CASE WHEN regexp_matches(${key}, '[a-z]{2}') THEN ${key} ELSE ${plain} END`;
  return `CASE WHEN regexp_matches(${name}, '^[a-z]') THEN '' ELSE '${NO_LETTER}' END || ${name}`;
}

// The column name_key is added when a table is loaded, because working it out at every look would be slow.
const NAMES = {
  substance: keyOf("substance_name", CHEMICAL_SIGNS), supplement: keyOf("label_name", CHEMICAL_SIGNS),
  cosmetic: keyOf("inci_name", CHEMICAL_SIGNS), supplement_label: keyOf("brand_name", SIGNS), health_claim: keyOf("subject_text", CHEMICAL_SIGNS),
};
export const nameKeyColumn = (table) => (table in NAMES ? `, ${NAMES[table]} AS name_key` : "");

// The rows of a list and, in A–Z order, how many names each letter has.
// select: everything found, with name_key and the columns that the usual order needs. name: the column of the name.
export async function orderedList(query, select, { isByName, from, limit }, { name, usual }) {
  const [rows, letters] = await Promise.all([
    query(`
      SELECT * FROM (SELECT *, count(*) OVER () AS match_count FROM (${select}))
      ${from === null ? "" : `WHERE name_key >= '${from}'`}
      ORDER BY ${isByName ? `name_key, ${name}` : usual} LIMIT ${limit}`),
    isByName ? query(`SELECT left(name_key, 1) AS letter, count(*) AS count FROM (${select}) GROUP BY ALL ORDER BY letter`) : [],
  ]);
  return { rows, letters };
}
