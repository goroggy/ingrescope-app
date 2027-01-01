// Building blocks of the queries.
// The 3D structure that a row shows, or null.
export const proteinOf = async (query, row) => (!row?.protein_pdb_id ? null
  : (await query(`SELECT * FROM protein_picture WHERE pdb_id = ${textLiteral(row.protein_pdb_id)}`))[0]);

export const LIST_LIMIT = 300;

// The text about a row with a column wikipedia_article; undefined if it has none.
export const articleOf = async (query, row) => (row?.wikipedia_article
  ? (await query(`SELECT * FROM wikipedia_text WHERE title = ${textLiteral(row.wikipedia_article)}`))[0] : undefined);

// What a derivative, a mixture or a label name is made from, each with its article. table: cosmetic_source or supplement_source.
export const sourcesIn = (query, table, column, id) => query(`
  SELECT ${table}.*, title, article, text, license, license_url
  FROM ${table} LEFT JOIN wikipedia_text ON title = wikipedia_article
  WHERE ${column} = ${id} ORDER BY position`);

// The drawing that a row with the two picture columns names, and the folder it is in; or null.
export async function pictureOfSource(database, source) {
  const [table, column, value] = source.picture_plant_file !== null ? ["plant_picture", "file", textLiteral(source.picture_plant_file)]
    : ["food_picture", "food_id", source.picture_food_id];
  return value === null || !database.has(table) ? null
    : { ...(await database.query(`SELECT * FROM ${table} WHERE ${column} = ${value}`))[0], folder: source.picture_plant_file !== null ? "plant-pictures" : "food-pictures" };
}

export const textLiteral = (value) => `'${value.replaceAll("'", "''")}'`;
export const textList = (values) => [...values].map(textLiteral).join(",");
// A filter without a choice sets no condition.
export const anyOf = (expression, selected) => (selected.size ? [`${expression} IN (${textList(selected.values())})`] : []);
export const whereClause = (conditions) => (conditions.length ? `WHERE ${conditions.join(" AND ")}` : "");

const GREEK = { "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "λ": "lambda", "μ": "mu", "ω": "omega" };

// The words of a search. A hyphen parts words as a space does ("fructose-1-phosphate" is also written "Fructose 1-phosphate"),
// but not in a CAS number. A sign alone, as the (-) of "(-)-Morphine", counts only if nothing else was typed.
export const searchWords = (text) => {
  const typed = text.toLowerCase().split(/\s+/).filter(Boolean);
  const words = typed.flatMap((word) => (/^[\d-]+$/.test(word) ? [word] : word.split("-"))).filter((word) => /[\p{L}\d]/u.test(word));
  return words.length ? words : typed;
};

// A Greek letter and its name find each other.
const spellings = (word) => {
  const letter = Object.keys(GREEK).find((key) => GREEK[key] === word);
  return letter ? [word, letter] : [...new Set([word, [...word].map((character) => GREEK[character] ?? character).join("")])];
};

// Every word of the search has to occur in one of the columns.
export const searchConditions = (text, columns) =>
  searchWords(text).map((word) =>
    `(${columns.flatMap((column) => spellings(word).map((spelling) => `contains(lower(${column}), ${textLiteral(spelling)})`)).join(" OR ")})`);

// A chosen path in a tree of columns; a null level means that the level is missing there.
export const pathCondition = (path, columns) =>
  `(${path.map((value, level) => `${columns[level]} ${value === null ? "IS NULL" : `= ${textLiteral(value)}`}`).join(" AND ")})`;
