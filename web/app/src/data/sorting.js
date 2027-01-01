// Sorting in the database, so that a table sorts everything found and not only the rows it shows.
import { textLiteral } from "./sql.js";

// Units of the same kind, with the factor to the first of them. Only these can be compared; any other unit is a kind of its own.
// An IU is a different amount for every vitamin, and a share by volume or in moles needs a density or a molar mass, so none is converted.
const UNIT_KINDS = [
  { "mg/100 g": 1, "mg/g": 100, "g/kg": 100 },
  {
    mg: 1, mgs: 1, "Milligram(s)": 1, g: 1000, gm: 1000, grams: 1000, "Gram(s)": 1000, kg: 1e6,
    mcg: 1e-3, ug: 1e-3, Micrograms: 1e-3, ng: 1e-6, "Nanogram(s)": 1e-6,
  },
  { mL: 1, "Milliliter(s)": 1, mcL: 1e-3 },
  { Kcal: 1, "Kcal(s)": 1, Calories: 1, "Calorie(s)": 1, "kcal/100 g": 1, kJ: 1 / 4.184 },
  { "mg/100 ml": 1 }, // of a drink; 100 g of it would need its density
  { "mcg DFE": 1, "mg DFE": 1000 },
  { "mcg RE": 1, "ug RE": 1, "mg RE": 1000 },
  { "mcg RAE": 1, "mg RAE": 1000 },
  { IU: 1, UI: 1 },
];

// An amount: sorted by its size within the units that can be compared, with those kinds of units one after the other.
export function amountKey(value, unit) {
  const cases = (resultOf) => UNIT_KINDS.flatMap((units, kind) =>
    Object.entries(units).map(([name, factor]) => `WHEN ${textLiteral(name)} THEN ${resultOf(kind, factor)}`)).join(" ");
  return {
    group: `CASE ${unit} ${cases((kind) => `'${kind}'`)} ELSE 'other ' || ${unit} END`,
    value: `${value} * CASE ${unit} ${cases((kind, factor) => factor)} ELSE 1 END`,
  };
}

// Words: capitals and accents make no difference, and an empty text counts as none.
export const textKey = (column) => `nullif(strip_accents(lower(${column})), '')`;

// sort: { key, isDescending } from the heading of a table, or null for the usual order.
// keys: for each sortable column an expression, or { group, value, text, isMissing }: the groups always come in the same order,
// and the text decides between equal values. Rows without a value come last in both directions.
export const orderBy = (sort, keys, usual) => (sort === null && !usual ? "" : `ORDER BY ${sortTerms(sort, keys, usual)}`);

// The same without the words ORDER BY.
export function sortTerms(sort, keys, usual) {
  if (sort === null)
    return usual;
  const key = keys[sort.key];
  if (key === undefined)
    throw new Error(`This table cannot be sorted by ${sort.key}.`);
  const { group, value, text, isMissing } = typeof key === "string" ? { value: key } : key;
  const direction = sort.isDescending ? "DESC" : "ASC";
  return [
    isMissing ?? `(${value}) IS NULL`, group, `${value} ${direction} NULLS LAST`, text && `${text} ${direction} NULLS LAST`, usual,
  ].filter(Boolean).join(", ");
}
