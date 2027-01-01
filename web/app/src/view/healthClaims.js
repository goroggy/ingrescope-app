// EU health claims. The texts are quotations and are shown unchanged: an authorised one always with its conditions of use,
// a refused or revoked one always with that status in front of it and apart from the authorised ones.
import { element, factList, formatCount, link, note, substanceLink, wordFor } from "./dom.js";

export const CLAIM_STATUSES = {
  authorised: "Authorised in the EU", non_authorised: "Not authorised in the EU", revoked: "Revoked, no longer authorised in the EU",
};
const LEGAL_BASES = {
  "Art. 13(1)": "general function", "Art. 13(5)": "function, newer or proprietary evidence",
  "Art. 14(1)(a)": "reduction of a disease risk", "Art. 14(1)(b)": "children's development and health",
};
const REFERENCE_TYPES = { efsa_opinion: "EFSA opinion", legal_act: "Legal act" };
export const basisText = (basis) => `${basis}: ${LEGAL_BASES[basis]}`;
const today = () => new Date().toISOString().slice(0, 10);

const joined = (nodes) => (nodes.length ? element("span", {}, nodes.flatMap((node, place) => [place ? "; " : "", node])) : null);

// Some legal acts have only the register's own number, which says nothing to a reader.
function referenceLink({ doi_url: doiUrl, reference_url: url, reference_text: text }) {
  const label = /^[\d/]+$/.test(text) ? `Official Journal (${text})` : text;
  return doiUrl || url ? link(doiUrl ?? url, label) : label;
}

function referenceFact(claim, type) {
  const rows = claim.references.filter((row) => row.reference_type === type);
  return [wordFor(rows.length, REFERENCE_TYPES[type]),
    rows.length === 0 ? null : element("div", {}, rows.map((row) => element("div", {},
      referenceLink(row),
      row.title ? element("div", { class: "note shortened", title: row.title }, row.title) : null)))];
}

// The page of the claims names the linked ingredients; on the card of an ingredient there is no such list.
const ingredientFact = (name, claim, relation) =>
  [name, joined((claim.substances ?? []).filter((row) => row.relation === relation).map(substanceLink))];

function wordingText({ claim_status: status, wording_source: source }) {
  if (source === "regulation")
    return "Wording of the legal act.";
  return status === "non_authorised" ? "Wording as submitted." : "Wording of the EU Register.";
}

// ingredientName: the ingredient on whose card the claim stands; null on the page of the claims.
function claimEntry(claim, ingredientName) {
  const isRefused = claim.claim_status === "non_authorised";
  const isProtected = claim.protected_until !== null && claim.protected_until >= today();
  return element("article", { class: `claim ${claim.claim_status}`, "data-claim": claim.claim_code },
    element("h3", {}, `Claim about ${claim.subject_text}`,
      claim.relation === "form" ? element("span", { class: "note" }, ` (${ingredientName} is a form of it)`) : null),
    element("p", {}, element("span", { class: `claim-status ${claim.claim_status}` }, CLAIM_STATUSES[claim.claim_status])),
    element("blockquote", {}, claim.claim_text),
    note(wordingText(claim)),
    factList([
      ["Reason for refusal", isRefused ? claim.non_authorisation_reason ?? "The register gives no reason." : null],
      ["Why revoked", claim.register_note],
      [claim.claim_status === "revoked" ? "Former conditions of use" : "Conditions of use", claim.conditions_of_use],
      ["Restrictions", claim.restriction_of_use], ["Footnote", claim.footnote_text],
      ["Protected", isProtected ? `Only ${claim.protected_for} may use this claim, until ${claim.protected_until}.` : null],
      ingredientFact("Ingredient", claim, "same"), ingredientFact("Forms of it", claim, "form"),
      ["Kind of claim", basisText(claim.legal_basis)], referenceFact(claim, "efsa_opinion"), referenceFact(claim, "legal_act"),
      ["EU Register", link(claim.register_url, claim.claim_code)],
    ]));
}

export const claimNotice = (snapshotDate) => note(
  "A claim may be used only for a food that meets its conditions. It does not say that a food in this app may bear it. ",
  "© European Union, ", link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"),
  `, EU Register of health claims and the legal acts it names, as of ${snapshotDate}. Only the Official Journal of the European Union is authentic.`);

// On the card of an ingredient: the authorised claims in sight, the others behind a line that names their status.
export function claimGroups(claims, ingredientName) {
  const entriesOf = (status) => claims.filter((claim) => claim.claim_status === status).map((claim) => claimEntry(claim, ingredientName));
  const authorised = entriesOf("authorised");
  const closed = (entries, text) => (entries.length
    ? element("details", {}, element("summary", {}, `${formatCount(entries.length)} ${wordFor(entries.length, "claim")} ${text}`), entries) : null);
  return element("div", { class: "claims" }, claimNotice(claims[0].snapshot_date),
    authorised.length ? authorised : note("None of them is authorised."),
    closed(entriesOf("non_authorised"), "not authorised in the EU"), closed(entriesOf("revoked"), "revoked in the EU"));
}

export const claimList = (claims) => element("div", { class: "claims" }, claims.map((claim) => claimEntry(claim, null)));
