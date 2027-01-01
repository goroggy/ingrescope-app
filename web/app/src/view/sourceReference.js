// Where a value comes from: the publication, else the database entry, else FooDB itself, which then names no original source.
import { element, link, wordFor } from "./dom.js";

const REFERENCES_IN_SIGHT = 2;

export function referenceLine({ kind, reference, url, doi_url: doiUrl }) {
  if (kind === "none")
    return element("div", { class: "no-reference" }, reference);
  if (kind === "publication")
    return element("div", {}, reference, url ? [" ", link(url, "PubMed")] : null, doiUrl ? [" ", link(doiUrl, "DOI")] : null);
  return element("div", {}, link(url, reference), element("span", { class: "note" }, kind === "website" ? " (website, not literature)" : " (database)"));
}

const doubtNote = ({ doubt, doubt_reason: reason }) => (doubt ? element("div", { class: "no-reference" }, `Doubtful: ${reason}`) : null);

// record: the row the references belong to, with its doubt.
export function referenceCell(references, record) {
  const lines = references.map(referenceLine);
  const more = lines.splice(REFERENCES_IN_SIGHT);
  return element("td", { class: "reference" }, doubtNote(record), lines,
    more.length ? element("details", {}, element("summary", {}, `${more.length} more ${wordFor(more.length, "reference")}`), more) : null);
}
