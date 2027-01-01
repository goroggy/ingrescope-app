// Everything that narrows a page at the moment: "Show all" lets go of it at once, each tag of one thing.
// The bar of the shown page stands in the header, on a narrow screen at the bottom, so it is in sight while scrolling.
import { element } from "./dom.js";

// The tags of a filter with several chosen items. A choice is a value or, in a tree, the path to it.
export const choiceTags = (chosen, onChange, labelOf = String) => [...chosen].map(([key, value]) => ({
  label: labelOf(Array.isArray(value) ? value.at(-1) : value),
  onRemove: () => onChange(new Map([...chosen].filter(([other]) => other !== key))),
}));

// tags: returns { label, onRemove } for what is chosen now. onReset: puts the page back to how it starts.
// The search boxes of the page are found here, so a page does not have to name them.
export function createFilterBar(container, { tags, onReset }) {
  const usedSearches = () => [...container.querySelectorAll('input[type="search"]')].filter((box) => box.value.trim());
  const clear = (box) => { box.value = ""; box.dispatchEvent(new Event("clear")); };
  const list = element("ul", { "aria-label": "Filters in use" });
  const node = element("div", { class: "filter-bar", hidden: true },
    element("button", {
      type: "button", class: "show-all", onclick: () => { onReset(); usedSearches().forEach(clear); update(); },
    }, "Show all"), list);

  function update() {
    const all = [...tags(), ...usedSearches().map((box) => ({
      label: `“${box.value.trim()}”`, hint: box.getAttribute("aria-label"), onRemove: () => { clear(box); update(); },
    }))];
    node.hidden = all.length === 0;
    list.replaceChildren(...all.map(({ label, hint = label, onRemove }) => element("li", {},
      element("button", { type: "button", class: "chip", title: hint, "aria-label": `Remove the filter ${label}`, onclick: onRemove },
        element("span", {}, label), " ×"))));
  }

  container.addEventListener("input", update);
  return { node, update };
}
