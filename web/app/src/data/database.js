// Starts DuckDB in the browser. Tables are loaded when a page first needs them.
import * as duckdb from "@duckdb/duckdb-wasm";
import engineModule from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url";
import engineWorker from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url";
import { nameKeyColumn } from "./nameOrder.js";
import { reviewed } from "./reviewed.js";
import { DOUBTFUL, KINDS, STATUSES, ZERO } from "../model/status.js";

const fileUrl = (path) => new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI);
// kind: what a reader can switch on and off. A recorded zero and a doubtful record are kinds of their own, whatever the status.
// A doubtful zero is doubtful: it does not say that the food has none.
// lowest and highest: the amount, or the ends of the range where the source gives one. Such a record has no quantity_value.
const OCCURRENCE_COLUMNS = `* REPLACE (status::evidence_status AS status),
  (CASE WHEN doubt IS NOT NULL THEN '${DOUBTFUL.key}'
    WHEN is_absent OR quantity_value = 0 THEN '${ZERO.key}' ELSE status END)::record_kind AS kind,
  coalesce(quantity_value, quantity_low) AS lowest, coalesce(quantity_value, quantity_high) AS highest`;
const megabytes = (bytes) => bytes / 1e6;

async function fetchChecked(path) {
  const response = await fetch(fileUrl(path));
  if (!response.ok)
    throw new Error(`${path}: HTTP ${response.status}. The data files belong in public/data.`);
  return response;
}

async function startEngine() {
  const database = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(engineWorker));
  await database.instantiate(new URL(engineModule, document.baseURI).href);
  await database.open({ query: { castBigIntToDouble: true, castDecimalToDouble: true } });
  const connection = await database.connect();
  // DuckDB adds its version and platform to this address: public/engine/<version>/<platform>/.
  await connection.query(`SET custom_extension_repository = '${fileUrl("engine").href}'`);
  const names = (list) => list.map(({ key }) => `'${key}'`).join(", ");
  await connection.query(`CREATE TYPE evidence_status AS ENUM (${names(STATUSES)})`);
  await connection.query(`CREATE TYPE record_kind AS ENUM (${names(KINDS)})`);
  return { database, connection };
}

export async function openDatabase() {
  const manifest = await (await fetchChecked("data/manifest.json")).json();
  const engine = startEngine();
  const loading = new Map();
  const size = (names) => megabytes(names.reduce((sum, name) => sum + manifest.files[name].bytes, 0));

  async function loadTable(name) {
    const content = fetchChecked(`data/${name}.parquet`).then((response) => response.arrayBuffer());
    const [{ database, connection }, buffer] = await Promise.all([engine, content]);
    await database.registerFileBuffer(`${name}.parquet`, new Uint8Array(buffer));
    const columns = name === "occurrence" ? OCCURRENCE_COLUMNS : `*${nameKeyColumn(name)}`;
    await connection.query(`CREATE TABLE ${name} AS SELECT ${columns} FROM ${reviewed(name, `read_parquet('${name}.parquet')`)}`);
    await database.dropFile(`${name}.parquet`);
  }

  // Too large to load whole: DuckDB reads only the needed parts of the file over HTTP.
  async function linkTable(name) {
    const { database, connection } = await engine;
    const url = fileUrl(`data/${name}.parquet`).href;
    await database.registerFileURL(`${name}.parquet`, url, duckdb.DuckDBDataProtocol.HTTP, false);
    await connection.query(`CREATE VIEW ${name} AS SELECT * FROM read_parquet('${name}.parquet')`);
  }

  function once(name, action) {
    if (!loading.has(name))
      loading.set(name, action(name).catch((error) => { loading.delete(name); throw error; }));
    return loading.get(name);
  }

  return {
    manifest,
    has: (name) => name in manifest.files,
    isLoaded: (names) => names.every((name) => loading.has(name)),
    size,
    load: (names) => Promise.all(names.map((name) => once(name, loadTable))),
    link: (name) => once(name, linkTable),
    query: async (sql) => (await (await engine).connection.query(sql)).toArray().map((row) => row.toJSON()),
  };
}
