// Opinions of the EU's scientific committee on a cosmetic ingredient. Only links: the app never says what the committee found.
import { element, formatCount, link, note, wordFor } from "./dom.js";

const today = () => new Date().toISOString().slice(0, 10);

function draftText({ comments_until: until }) {
  return until !== null && until >= today() ? `Draft, open for comments until ${until}` : "Draft";
}

const opinionEntry = (row) => element("li", { "data-opinion": row.opinion_id },
  link(row.opinion_url, row.title),
  element("div", { class: "note" }, [
    row.opinion_status === "preliminary" ? draftText(row) : null,
    row.document_type === "opinion" ? null : row.document_type[0].toUpperCase() + row.document_type.slice(1),
    row.opinion_number ?? row.committee, // the number begins with the committee
    row.adopted_on ?? "no exact date",
    row.final_version_on === null ? null : `final version ${row.final_version_on}`,
  ].filter((part) => part !== null).join(" · ")));

const opinionList = (rows) => element("ul", { class: "opinions" }, rows.map(opinionEntry));

// The opinions on the ingredient itself in sight, those on a group behind a line that says so.
export function opinionSection(opinions) {
  const subject = opinions.filter((row) => row.relation === "subject");
  const group = opinions.filter((row) => row.relation === "group");
  return element("section", { class: "opinion-section" },
    element("h3", {}, "Opinions of the EU's scientific committee"),
    opinions.length === 0 ? note("No opinion is linked to this ingredient. This does not mean that it was never assessed.") : [
      subject.length ? opinionList(subject) : null,
      group.length ? element("details", { class: "related" },
        element("summary", {}, `${formatCount(group.length)} ${wordFor(group.length, "opinion")} on a group or topic that includes it`), opinionList(group)) : null,
      note("A later opinion can replace an earlier one. The opinions are those of the independent committee, not necessarily the position of the European Commission. ",
        "Opinions: Scientific Committee on Consumer Safety and its predecessors, © European Union, ",
        link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"), "."),
    ]);
}
