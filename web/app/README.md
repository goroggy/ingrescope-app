# IngreScope web app

The pages Start, Foods, Ingredients, US Supplements, EU Health Claims, Allergens, EU Cosmetic Ingredients and Sources, as a static site: no server, no account. The data are Parquet files that DuckDB-WASM reads in the browser.
FooDB is CC BY-NC 4.0, so the data and any site built from it are non-commercial. `public/data`, `public/food-pictures` and `dist` are git-ignored.

```powershell
npm start               # opens the built site
npm run build           # builds dist, with the text pages
npm run textpages       # writes only the text pages again
npm test                # filter rules
npm run test:pages      # opens every page in headless Chrome, desktop and phone size
npm run test:textpages  # compares every text page with the data files (Python with duckdb)
npm run test:filters    # every filter against every other list and table, and picking by mouse, keyboard and touch
npm run measure         # load and filter times
```

- `src/data/`: DuckDB-WASM and all SQL
- `src/model/`: filter rules and evidence status, no SQL or DOM
- `src/pages/`: one module per page; each loads only the tables it needs
- `src/view/`: display parts shared by the pages
- `review/mass_balance.py`: finds the sources whose water, protein, fat, carbohydrate and ash weigh more than the food itself, and writes `src/model/massBalance.json`.
  The app and the text pages treat their amounts as doubtful. Run it again after every change of the data files; `npm run test:textpages` fails if it was forgotten.
- `textpages/`: writes one plain page per food (`food/watercress/`) and per substance with a recorded amount (`ingredient/quercetin/`), two lists of them and `sitemap.xml`,
  for search engines and readers without JavaScript. They come from the same data files, rules and display parts as the app, at every build; they need an installed Chrome.
  Their public address is the `homepage` in `package.json`.
- `tests/`: unit tests, page test, timing

The data files and pictures are in the branch `gh-pages`. To build the app, copy its folder `data` and its picture folders into `public`.
`public/engine` holds DuckDB's Parquet reader, so the app does not contact extensions.duckdb.org. It has to match the
DuckDB version inside `@duckdb/duckdb-wasm`: after an update of that package, download the file again from
`https://extensions.duckdb.org/<version>/wasm_eh/parquet.duckdb_extension.wasm` and update `public/THIRD_PARTY_NOTICES.txt`.
