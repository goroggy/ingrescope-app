// Small helpers shared by the views. Text always goes in as a text node, never as HTML.
import { fattyAcidNamed } from "../model/fattyAcids.js";
import { KINDS } from "../model/status.js";

export function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on"))
      node.addEventListener(name.slice(2), value);
    else if (value === true)
      node.setAttribute(name, "");
    else if (value !== false && value !== null)
      node.setAttribute(name, value);
  }
  node.append(...children.flat().filter((child) => child !== null));
  return node;
}

export const link = (url, text) => element("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, text);
// Opens PubMed with the name of the substance and its common names; the app itself holds no literature about substances.
export function pubmedSearch({ substance_name: name, common_name: commonNames }) {
  const names = [fattyAcidNamed(name)?.literature ?? name, ...(commonNames?.split("; ") ?? [])].map((text) => text.replaceAll('"', ""));
  const different = names.filter((text, place) => names.findIndex((other) => other.toLowerCase() === text.toLowerCase()) === place);
  const term = different.map((text) => `"${text}"`).join(" OR ");
  return link(`https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(term)}`, "Search PubMed");
}
export const note = (...content) => element("p", { class: "note" }, ...content);
export const RECORDS_ARE_NO_WEIGHT = "Many records do not make a value more certain: several can go back to one publication.";
// Where readers can write to; the only place in the app that holds the address.
const CONTACT_ADDRESS = "gorog.gyorgy@semmelweis.hu";
export const contactPanel = () => element("section", { class: "panel section contact" }, element("h2", {}, "Write to us"),
  element("p", {}, "Do you have a question, did you find a mistake, or do you like the app? Send an e-mail to ",
    element("a", { href: `mailto:${CONTACT_ADDRESS}?subject=IngreScope` }, CONTACT_ADDRESS), "."),
  note("If it is about a number, please say which food or ingredient you were looking at. We see your e-mail address only if you write to us."));
export const heading = (text, detail = "") => element("h2", {}, `${text} `, element("span", { class: "note" }, detail));

export const formatCount = (value) => value.toLocaleString("en-US");
// "1 food", "2 foods": the word for a counted thing.
export const wordFor = (count, singular) => (count === 1 ? singular : `${singular}s`);
export const formatQuantity = (value) => value.toLocaleString("en-US", { maximumSignificantDigits: 4 });
export const formatRange = (low, high) =>
  low === high ? formatQuantity(low) : `${formatQuantity(low)}–${formatQuantity(high)}`;
// The method Phenol-Explorer names (hydrolysis also sets free what is bound, so its two methods do not measure the same), or the note that the
// amount was corrected from the article.
export const methodNote = (method) => (method ? element("div", { class: "note" }, method) : null);
// Beside an amount of Dr. Duke's database.
export const drynessMark = (isUnknown) => (isUnknown
  ? element("span", { class: "doubt", title: DRYNESS_TEXT }, "Fresh or dry?")
  : null);
// How many of the records found none. They count in the median and the range.
export const recordCountCell = ({ record_count: count, zero_count: zeros }) => element("td", { class: "number" }, formatCount(count), zeros ? note(`${formatCount(zeros)} of zero`) : null);
export const DRYNESS_TEXT = "“Fresh or dry?” means that the source does not say whether the amount is of the fresh or the dried material. A range can go from one to the other.";

export const allergenMark = (isAllergen) =>
  isAllergen ? element("span", { class: "allergen", title: "Linked to an allergen" }, "⚠") : null;

export const doubtMark = (isDoubtful) => (isDoubtful
  ? element("span", { class: "doubt", title: "The unit of this value is probably wrong in FooDB" }, "unit?")
  : null);

export const statusLabel = (key) => KINDS.find((kind) => kind.key === key).label;

export function statusDot(key) {
  return element("span", { class: `dot ${key}`, title: statusLabel(key), role: "img", "aria-label": statusLabel(key) });
}

export const substanceLink = (row) =>
  (row.substance_id === null ? null : element("a", { href: `#/ingredient/${row.substance_id}` }, row.substance_name));

// A few sentences of Wikipedia about a food, an organism or a substance, with the credit that their licence asks for.
export const wikipediaText = (article) => element("div", { class: "about" },
  element("p", {}, article.text),
  note("Shortened from the Wikipedia article ", link(article.article, article.title), ", ", link(article.license_url, article.license), "."));

export const shownOf = (rows) =>
  rows.length && rows.length < rows[0].match_count
    ? `first ${formatCount(rows.length)} of ${formatCount(rows[0].match_count)}`
    : `${formatCount(rows.length)}`;

export const factList = (facts) => element("dl", {}, facts
  .filter(([, value]) => value !== null && value !== "")
  .flatMap(([name, value]) => [element("dt", {}, name), element("dd", {}, value)]));

// headings: a text, or { label, key } for a column that can be sorted by; sort: { current(), pick(key) }, see sortedTable.js.
function headingCell(heading, sort) {
  if (typeof heading === "string")
    return element("th", { scope: "col" }, heading);
  const { label, key } = heading;
  const current = sort.current();
  const direction = current?.key !== key ? null : current.isDescending ? "descending" : "ascending";
  return element("th", { scope: "col", "aria-sort": direction }, element("button", {
    type: "button", class: "sort", "data-key": `sort ${key}`, title: `Sort by ${label.toLowerCase()}`, onclick: () => sort.pick(key),
  }, label));
}

export const table = (headings, rows, sort) => element("div", { class: "scroll", tabindex: "0" },
  element("table", {},
    element("thead", {}, element("tr", {}, headings.map((entry) => headingCell(entry, sort)))),
    element("tbody", {}, rows)));

export const tableRow = (...cells) => element("tr", {}, cells.map((cell) =>
  (cell instanceof HTMLTableCellElement ? cell : element("td", {}, cell === null ? "" : cell))));
// Long text cut to two lines, for a list whose details show the whole text.
export const shortened = (content) => (content === null ? null : element("span", { class: "shortened" }, content));
export const numberCell = (value) => element("td", { class: "number" }, value === null ? "" : value);

// The substance behind a cosmetic ingredient. Often it is only a relative, such as the acid of an ester, or an EU entry for a group; that
// is not the ingredient, so it shows on request only.
export const cosmeticSubstance = (row) => (row.substance_id === null || row.is_same_substance ? substanceLink(row)
  : element("details", { class: "related" }, element("summary", {}, "Related entry only"), substanceLink(row)));
// The same for a list: the relative is named in the details only.
export const cosmeticSubstanceShort = (row) => (row.substance_id === null || row.is_same_substance
  ? shortened(substanceLink(row)) : element("span", { class: "note" }, "Related entry only"));

// The drawing of a food or of the organism it comes from; picture is a row of the picture table.
export const drawing = (picture, name, folder = "food-pictures") => creditedPicture({
  url: `./${folder}/${encodeURIComponent(picture.file)}`, alternative: `${name}: ${picture.subject}`,
  creator: picture.creator, license: picture.license, licenseUrl: picture.license_url, sourceUrl: picture.source_url,
  subject: picture.subject_note ? `${picture.subject} (${picture.subject_note})` : picture.subject, changes: picture.changes,
});

// The 3D structure of a protein; picture is a row of the protein picture table.
export const proteinPicture = (picture, name) => creditedPicture({
  url: `./protein-pictures/${picture.file}`, alternative: `3D structure of a protein, for ${name}: ${picture.subject}`,
  creator: `Structure: ${picture.title}. Picture: ${picture.creator}`, license: picture.license, licenseUrl: picture.license_url,
  sourceUrl: picture.source_url, sourceName: `PDB ${picture.pdb_id}`,
  subject: picture.is_example ? `${picture.subject} (an example; the name covers others too)` : picture.subject,
});

// A picture with the credit its licence asks for, always in sight.
// subject is only known for the food pictures, changes for those that were changed.
export function creditedPicture({ url, alternative, creator, license, licenseUrl, sourceUrl, sourceName = "Source", subject, changes }) {
  return element("figure", {},
    element("img", { src: url, alt: alternative, loading: "lazy" }),
    element("figcaption", { class: "note" },
      subject ? `Shows: ${subject}. ` : null,
      creator ? `${creator.replace(/\.$/, "")}. ` : null,
      licenseUrl ? link(licenseUrl, license) : license, ".",
      sourceUrl ? [" ", link(sourceUrl, sourceName), "."] : null,
      changes ? ` Changed: ${changes}.` : null));
}
