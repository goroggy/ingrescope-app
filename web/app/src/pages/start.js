// The Start page: what this is, how much is in it, and the way to the other pages.
import { LEFT_OUT_SUBSTANCES } from "../data/reviewed.js";
import { contactPanel, element, formatCount, link } from "../view/dom.js";

export const tables = () => [];

const CARDS = [
  { page: "food", title: "Foods", table: "food", unit: "foods", text: "What was recorded, detected or predicted in a food, by food group and by the organism it comes from." },
  { page: "ingredient", title: "Ingredients", table: "substance", unit: "substances", text: "One substance from every side: foods, supplements, cosmetics, packaged products and regulation, with a link to search PubMed." },
  { page: "supplements", title: "US Supplements", table: "supplement_label", unit: "products", text: "Ingredients as they stand on US supplement labels, with typical doses, brands and products." },
  { page: "claims", title: "EU Health Claims", table: "health_claim", unit: "claims", text: "What EU law allows to be said about health on foods and supplements, under which conditions, and what was refused and why." },
  { page: "allergens", title: "Allergens", table: "allergen", unit: "allergens", text: "The allergens named by EU food and cosmetics law, and the foods and substances linked to them." },
  { page: "cosmetics", title: "EU Cosmetic Ingredients", table: "cosmetic", unit: "INCI names", text: "Ingredients by INCI name, with their function, what the EU restricts or prohibits, and links to the opinions of its scientific committee." },
];
const SOURCES = [
  ["FooDB", "https://foodb.ca"], ["NIH DSLD", "https://dsld.od.nih.gov"], ["EU CosIng", "https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database_en"],
  ["EU Scientific Committee on Consumer Safety", "https://health.ec.europa.eu/scientific-committees/scientific-committee-consumer-safety-sccs_en"],
  ["EU Register of health claims", "https://ec.europa.eu/food/food-feed-portal/screen/health-claims/eu-register"],
  ["Open Food Facts", "https://world.openfoodfacts.org"], ["ClassyFire", "http://classyfire.wishartlab.com"], ["PubChem", "https://pubchem.ncbi.nlm.nih.gov"],
  ["MeSH", "https://www.nlm.nih.gov/mesh/"], ["NCBI Taxonomy", "https://www.ncbi.nlm.nih.gov/taxonomy"], ["PubMed", "https://pubmed.ncbi.nlm.nih.gov"], ["Wikimedia Commons", "https://commons.wikimedia.org"],
];

export async function create(container, { database: { manifest } }) {
  const rows = (table) => formatCount(manifest.files[table].rows - (table === "substance" ? LEFT_OUT_SUBSTANCES.length : 0));
  container.append(element("div", { class: "start" },
    element("section", { class: "hero" },
      element("h1", {}, "What is in what we eat, take and put on our skin?"),
      element("p", {}, `IngreScope connects ${rows("substance")} substances with foods, US supplements and EU cosmetic ingredients. `
        + `It says for each of ${rows("occurrence")} food records whether an amount is given, the substance was only detected, or its presence is a prediction. At first you see only amounts above zero that are not marked as doubtful, each with its source, or with FooDB where that names no original one. The rest can be switched on.`)),
    element("nav", { class: "cards", "aria-label": "Pages" }, CARDS.map(({ page, title, table, unit, text }) =>
      element("a", { class: "panel", href: `#/${page}` },
        element("h2", {}, title), element("strong", {}, rows(table)), ` ${unit}`, element("p", { class: "note" }, text)))),
    element("div", { class: "facts" },
      element("section", { class: "panel" }, element("h2", {}, "Sources"),
        element("p", {}, SOURCES.flatMap(([name, url], index) => [index ? " · " : "", link(url, name)])),
        element("p", { class: "note" }, `Data exported on ${manifest.exported_on}. `, element("a", { href: "#/sources" }, "Terms and required citations")),
        element("p", { class: "note" }, "In a random sample of 200 measured substances, 9.5% had an error. ", element("a", { href: "#/sources" }, "How reliable is it?"))),
      element("section", { class: "panel" }, element("h2", {}, "LLM-ready"),
        element("p", {}, "AI agents can read ", element("a", { href: "./llms.txt" }, "llms.txt"),
          ": it describes every table in plain Markdown and links to the Parquet files this page itself reads.")),
      element("section", { class: "panel" }, element("h2", {}, "Free, non-commercial"),
        element("p", {}, "No account, no tracking, no server: the database runs in your browser. We collect nothing about you. The data may be used and shared for non-commercial purposes."),
        element("p", { class: "note" }, "The pictures come with the app too, so no other site sees your visit unless you follow a link."))),
    contactPanel()));
  return { show: async () => {} };
}
