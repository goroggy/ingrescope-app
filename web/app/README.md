# IngreScope web app

The pages Start, Foods, Ingredients, US Supplements, EU Health Claims, Allergens, EU Cosmetic Ingredients and Sources, as a static site: no server, no account. The data are Parquet files that DuckDB-WASM reads in the browser.
FooDB is CC BY-NC 4.0, so the data and any site built from it are non-commercial. `public/data`, `public/food-pictures` and `dist` are git-ignored.

```powershell
npm start               # opens the built site
npm run build           # builds dist
npm test                # filter rules
npm run test:pages      # opens every page in headless Chrome, desktop and phone size
npm run test:filters    # every filter against every other list and table, and picking by mouse, keyboard and touch
npm run measure         # load and filter times
```

- `src/data/`: DuckDB-WASM and all SQL
- `src/model/`: filter rules and evidence status, no SQL or DOM
- `src/pages/`: one module per page; each loads only the tables it needs
- `src/view/`: display parts shared by the pages
- `tests/`: unit tests, page test, timing

The data files and pictures are in the branch `gh-pages`. To build the app, copy its folder `data` and its picture folders into `public`.
`public/engine` holds DuckDB's Parquet reader, so the app does not contact extensions.duckdb.org. It has to match the
DuckDB version inside `@duckdb/duckdb-wasm`: after an update of that package, download the file again from
`https://extensions.duckdb.org/<version>/wasm_eh/parquet.duckdb_extension.wasm` and update `public/THIRD_PARTY_NOTICES.txt`.
