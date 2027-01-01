// The Sources page: the project's own attribution and licence files, and the credit of every food and plant picture.
import { marked } from "marked";
import attribution from "../../../../ATTRIBUTION.md?raw";
import dataLicense from "../../../../DATA_LICENSE.md?raw";
import { DATA_PACKAGE } from "../model/dataPackage.js";
import MASS_BALANCE from "../model/massBalance.json" with { type: "json" };
import { orderBy, textKey } from "../data/sorting.js";
import { contactPanel, element, formatCount, heading, link, note, table, tableRow } from "../view/dom.js";
import { createSorting, sortedPart } from "../view/sortedTable.js";

export const tables = (database) => ["plant_picture", "protein_picture", ...(database.has("food_picture") ? ["food_picture", "food"] : [])];

function documentPanel(markdown) {
  const panel = element("section", { class: "panel document" });
  panel.innerHTML = marked.parse(markdown); // These two files are part of the project, not user input.
  for (const anchor of panel.querySelectorAll('a[href^="http"]'))
    Object.assign(anchor, { target: "_blank", rel: "noopener noreferrer" });
  return panel;
}

const creditRow = (row, subject) => tableRow(
  subject, row.title, row.creator, row.license_url ? link(row.license_url, row.license) : row.license, row.changes,
  row.source_url ? link(row.source_url, "Source") : null);

// The credits of one kind of pictures. subject: the column that names what a picture shows.
async function credits(query, onError, { title, subjectHeading, source, subject }) {
  const sorts = {
    subject: textKey(subject), title: textKey("title"), creator: textKey("creator"), license: textKey("license"), changes: textKey("changes"),
  };
  const headings = [
    { label: subjectHeading, key: "subject" }, { label: "Title", key: "title" }, { label: "Creator", key: "creator" },
    { label: "Licence", key: "license" }, { label: "Changes", key: "changes" }, "",
  ];
  const load = (sort) => query(`SELECT * FROM ${source} ${orderBy(sort, sorts, subject)}`);
  return element("section", { class: "panel section" }, heading(title), sortedPart({
    sorting: createSorting(), rows: await load(null), load, onError,
    draw: (rows, sort) => table(headings, rows.map((row) => creditRow(row, row[subject])), sort),
  }));
}

// The numbers are those of the third sample, drawn on 2026-12-31, before the corrections that led to version 1.0.3. "Known limits" in the data dictionary has the rest.
const reliabilityPanel = () => element("section", { class: "panel document", id: "reliability" }, heading("How reliable is it?"),
  element("p", {}, "We checked a random sample of 200 substances with a measured amount in a food. 19 of them had an error somewhere (9.5%; 95% interval 6.2 to 14.4%), "
    + "and for 10 of them it was visible in the published data (5.0%; 2.7 to 9.0%): a wrong amount, a wrong name or number, or a strong suspicion of one. "
    + "The visible errors that were found were corrected or marked afterwards, but others surely remain."),
  element("ul", {}, [
    "Most food records are predictions of FooDB, not measurements. They are hidden at first, and we did not check them.",
    "An amount is what one source recorded, mostly through FooDB. Another variety, soil, season or method gives another amount.",
    "Only part of the amounts that come from articles was compared with the article itself.",
    `Where the water, protein, fat, carbohydrate and ash of one source weigh more than ${MASS_BALANCE.mostGrams} g in 100 g, the app hides the amounts behind it as doubtful: ${formatCount(MASS_BALANCE.hiddenAmounts)} records, most of them of Dr. Duke's database, which mixes fresh and dried material. `
      + "This is a rule of the app. The downloadable files do not have these marks yet; the next version of the data will.",
    "A missing record never means that the substance is not in the food.",
    "Links between names on labels, plants and substances were made largely by rules. Doubtful ones were left out, so some are missing.",
  ].map((text) => element("li", {}, text))),
  element("p", {}, "Before you rely on a number, open its source. ", element("a", { href: "./docs/DATA_DICTIONARY.md" }, "Data dictionary and all known limits"), "."));

function citationPanel({ version, year, doi, title, author }) {
  const address = `https://doi.org/${doi}`;
  return element("section", { class: "panel document", id: "citation" }, heading("Cite or download the data"),
    element("p", {}, `${author} (${year}). `, element("i", {}, title), ` (version ${version}) [Data set]. Zenodo. `, link(address, address)),
    element("p", {}, "The package at this address holds the data tables as Parquet files, for non-commercial use. "
      + "This app reads the same kind of files, as ", element("a", { href: "./llms.txt" }, "llms.txt"), " describes."),
    note("Please also credit the sources named below, above all the one a number comes from."));
}

export async function create(container, { database, onError }) {
  const { query } = database;
  const plants = await credits(query, onError, { title: "Plant picture credits", subjectHeading: "Plant", source: "plant_picture", subject: "subject" });
  const proteins = await credits(query, onError, { title: "Protein picture credits", subjectHeading: "Protein", source: "protein_picture", subject: "subject" });
  const foods = database.has("food_picture") ? await credits(query, onError, {
    title: "Food picture credits", subjectHeading: "Food", source: "food_picture JOIN food USING (food_id)", subject: "food_name",
  }) : "";
  container.append(element("div", { class: "reading" },
    reliabilityPanel(),
    citationPanel(DATA_PACKAGE),
    contactPanel(),
    documentPanel(attribution),
    documentPanel(dataLicense),
    element("section", { class: "panel document" }, heading("Your privacy"),
      note("We collect nothing about you, and the app stores nothing in your browser. Data and pictures all come from the address of "
        + "this app; another site sees you only if you follow a link to it. "
        + "The app is hosted on GitHub Pages: like every web host, GitHub receives the IP address of its visitors. We do not get to see it. "
        + "The structural formulas were taken from PubChem, the protein structures from the RCSB Protein Data Bank, the short texts about foods and ingredients from Wikipedia and the botanical plates of supplements from Wikimedia Commons.")),
    element("section", { class: "panel document" }, heading("Software in this app"),
      note("The code of the app is under the MIT licence: ", link("https://github.com/goroggy/ingrescope-app", "source code"), "."),
      note("The database engine is DuckDB. It and the other libraries are under permissive licences: "),
      link(`${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`, "Third-party notices")),
    plants, proteins, foods));
  return { show: async () => {} };
}
