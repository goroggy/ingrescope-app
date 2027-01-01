// How a data file becomes a table. The app in the browser and the script that writes the text pages both read the files this way.
import { nameKeyColumn } from "./nameOrder.js";
import { reviewed } from "./reviewed.js";
import { DOUBTFUL, KINDS, STATUSES, ZERO } from "../model/status.js";

// kind: what a reader can switch on and off. A recorded zero and a doubtful record are kinds of their own, whatever the status.
// A doubtful zero is doubtful: it does not say that the food has none.
// lowest and highest: the amount, or the ends of the range where the source gives one. Such a record has no quantity_value.
const OCCURRENCE_COLUMNS = `* REPLACE (status::evidence_status AS status),
  (CASE WHEN doubt IS NOT NULL THEN '${DOUBTFUL.key}'
    WHEN is_absent OR quantity_value = 0 THEN '${ZERO.key}' ELSE status END)::record_kind AS kind,
  coalesce(quantity_value, quantity_low) AS lowest, coalesce(quantity_value, quantity_high) AS highest`;

const names = (list) => list.map(({ key }) => `'${key}'`).join(", ");
export const TYPES = [`CREATE TYPE evidence_status AS ENUM (${names(STATUSES)})`, `CREATE TYPE record_kind AS ENUM (${names(KINDS)})`];

// file: the SQL that reads the file of the table.
export const createTable = (name, file) =>
  `CREATE TABLE ${name} AS SELECT ${name === "occurrence" ? OCCURRENCE_COLUMNS : `*${nameKeyColumn(name)}`} FROM ${reviewed(name, file)}`;
