// The compound filter with the allergen filter above it.
import { allergenMark, element, formatCount, statusDot } from "./dom.js";
import { createFilterList } from "./filterList.js";

const ALLERGEN_CHOICES = [{ value: true, label: "Linked to an allergen" }, { value: false, label: "No link to an allergen" }];

export function createCompoundList({ selected, onChange, onToggleAllergen, onSearch, whenEmpty, order }) {
  let chosenCount = 0; // chosen compounds that pass the other filters
  const allergenBar = element("div", { class: "chips" });
  const list = createFilterList("Compounds", { selected, onChange, onSearch, whenEmpty, order, above: allergenBar, attributes: { id: "compounds" } });

  // A chosen compound that is not among the listed ones stays on top, so it can be switched off.
  function renderRows(found) {
    const compounds = found.rows;
    order.render(found);
    const listed = new Set(compounds.map((compound) => String(compound.substance_id)));
    const missing = [...selected()].filter(([key]) => !listed.has(key))
      .map(([key, value]) => ({ key, value, label: value.name, count: null }));
    list.render([...missing, ...compounds.map((compound) => ({
      key: String(compound.substance_id), value: { id: compound.substance_id, name: compound.substance_name },
      label: compound.substance_name, count: compound.record_count,
      lead: statusDot(compound.best_status), mark: allergenMark(compound.is_allergen),
    }))], (isNarrowed) => (isNarrowed ? formatCount(chosenCount) : order.shownText(compounds)));
  }

  function render({ selection, compounds, allergenCounts, totals }) {
    chosenCount = totals.compound_count;
    allergenBar.replaceChildren(...ALLERGEN_CHOICES.map(({ value, label }) => {
      const count = allergenCounts.find((row) => row.is_allergen === value)?.compound_count ?? 0;
      return element("button", {
        type: "button", class: "chip", "aria-pressed": String(selection.allergen.has(value)),
        onclick: () => onToggleAllergen(value),
      }, allergenMark(value), `${label} ${formatCount(count)}`);
    }));
    renderRows(compounds);
  }

  return { node: list.node, render, renderRows, showOthers: list.showOthers, clearSearch: list.clearSearch };
}
