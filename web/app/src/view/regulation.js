// The entries of an ingredient or a substance in the annexes of the EU Cosmetics Regulation.
import { element, factList, note } from "./dom.js";

const dateText = (value) => new Date(value).toISOString().slice(0, 10);

// How CosIng ties an ingredient to an entry; an ingredient that is simply listed needs no words.
const RELATIONS = { conditional: "only under a condition", to_consider: "CosIng asks to consider whether this entry applies" };

export const regulationList = (entries) => element("div", { class: "entries" }, entries.map((entry) => element("div", {},
  element("h3", {}, entry.status, entry.entry_number ? `, entry ${entry.entry_number}` : ""),
  entry.origin === "same_substance" ? note("CosIng does not link this entry here; taken over because the entry names the same substance.") : "",
  entry.entry_note ? note(`Remark of IngreScope: ${entry.entry_note}`) : "", // CosIng does not say this
  factList([
    ["Applies", RELATIONS[entry.relation] ?? null], [RELATIONS[entry.relation] ? "Condition" : "Detail in CosIng", entry.condition_text ?? null], ["Entry", entry.entry_subject ?? "CosIng gives only its number here."],
    ["Meaning", entry.authorization_scope ?? null], ["Products", entry.product_types ?? null], ["Limit or permitted use", entry.max_concentration], ["Conditions of use", entry.conditions_of_use],
    ["Wording and warnings", entry.warning_label], ["In force from", entry.effective_from === null ? null : dateText(entry.effective_from)],
  ]))));
