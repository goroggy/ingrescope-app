// What a cosmetic ingredient or a supplement is made from: the picture and the text show the source, never the ingredient or the product.
import { pictureOfSource } from "../data/sql.js";
import { drawing, element, heading, link, note, wikipediaText } from "./dom.js";

const MOST_SOURCES_IN_FULL = 4; // a mixture of more is a list of names

// Adds the pictures, if there are only a few sources.
export const withPictures = (database, sources) => (sources.length > MOST_SOURCES_IN_FULL ? sources
  : Promise.all(sources.map(async (source) => ({ ...source, picture: await pictureOfSource(database, source) }))));

// The name, and the Latin one beside it if that is another. An organism without an English name has only the Latin one.
const nameOf = (source) => (source.source_name === source.organism ? element("i", {}, source.organism) : source.source_name);
const latinName = (source) => (source.organism === null || source.organism === source.source_name ? null : element("i", {}, source.organism));

const fullSource = (source) => element("div", { class: "source" },
  element("div", {},
    element("h3", {}, nameOf(source)),
    latinName(source) && element("p", {}, latinName(source)),
    source.text && wikipediaText(source),
    source.article && element("p", {}, "More about it: ", link(source.article, "Wikipedia"))),
  source.picture ? drawing(source.picture, source.source_name, source.picture.folder) : null);

const shortSource = (source) => element("li", {},
  source.article === null ? nameOf(source) : link(source.article, nameOf(source)),
  latinName(source) && [", ", latinName(source)]);

function part(sources, title, explanation) {
  if (!sources.length)
    return null;
  return element("section", { class: "source-section" }, heading(title), note(explanation),
    sources.length > MOST_SOURCES_IN_FULL ? element("ul", {}, sources.map(shortSource)) : element("div", { class: "sources" }, sources.map(fullSource)));
}

export const supplementSourceSection = (sources) => part(sources, "What the label names",
  "The pictures and texts show the plant or the material, not the product or its dose.");

// sources: the rows of cosmetic_source with the article of each, and with its picture if there are only a few.
export function sourceSection(sources) {
  return element("div", {},
    part(sources.filter(({ kind }) => kind === "source"), "Made from or with", "The pictures and texts show the source, not the ingredient itself."),
    part(sources.filter(({ kind }) => kind === "base"), "Kind of material", "What the ingredient is built on, in general."));
}
