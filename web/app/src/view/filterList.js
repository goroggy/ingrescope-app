// The one component behind every filter list. A click chooses one item, Ctrl or Cmd with the click (or with Enter or
// Space) adds or removes one. Touch screens have no such key, so there a "Multi" button in the header does the same.
// What is chosen narrows this list too; "Show other options" brings the rest back.
import { pathKey, pick } from "../model/selection.js";
import { element, note } from "./dom.js";
import { createNameToggle } from "./nameOrder.js";
import { choiceRows, createNarrowing, keepingFocus, searchBox } from "./picker.js";

const nothingMatches = () => [note("Nothing matches.")];

// selected: returns the current Map of the page; it is read at the click, so quick clicks do not lose each other.
// draw: turns choices { key, value, label, count, ... } into nodes. above: a node between the title and the search box.
// whenEmpty: what to show if there is nothing to choose.
// order: from createNameOrder, for a list that is cut. hasNameOrder: all choices are there, so the list sorts them by itself.
export function createFilterList(title, { selected, onChange, onSearch, draw = choiceRows, above = null, whenEmpty = nothingMatches, className = "", attributes = {}, order = null, hasNameOrder = false }) {
  let isMulti = false;
  let shown = null; // what was rendered last
  const narrowing = createNarrowing(() => render(...shown));
  const detail = element("span", { class: "note" });
  const multi = element("button", {
    type: "button", class: "chip multi", "aria-pressed": "false", "aria-label": `Multi-select in ${title}`,
    onclick: () => { isMulti = !isMulti; multi.setAttribute("aria-pressed", String(isMulti)); },
  }, "Multi");
  const byName = hasNameOrder ? createNameToggle(title, () => { list.scrollTop = 0; render(...shown); }) : null;
  const list = element("div", {
    class: "list", role: "group", "aria-label": title, title: "Ctrl+click (Cmd on a Mac) adds or removes an item",
    // Browsers turn Enter and Ctrl+Space into a click by themselves, but not Ctrl+Enter.
    onkeydown: (event) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.target.classList.contains("expander"))
        return;
      event.preventDefault();
      event.target.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    },
  });
  const search = onSearch ? searchBox(`Search ${title}`, (text) => { narrowing.open(text !== ""); onSearch(text); }, "Search") : null;
  const node = element("section", { class: `panel filter ${className}`, "aria-label": title, ...attributes },
    element("div", { class: "head" }, element("h2", {}, `${title} `, detail), element("div", { class: "head-buttons" }, order ? order.button : byName && byName.button, multi)), above, search, order && order.letterRow, list);
  order?.watch(list);

  function onPick(choice, event) {
    const isAdding = isMulti || event.ctrlKey || event.metaKey;
    narrowing.open(isAdding);
    onChange(pick(selected(), choice.key, choice.value, isAdding));
  }

  // detailText: beside the title; a function gets whether the list is narrowed to what is chosen.
  function render(choices, detailText = "") {
    shown = [choices, detailText];
    const chosen = selected();
    const isNarrowed = narrowing.isNarrowed(chosen.size > 0);
    detail.textContent = typeof detailText === "function" ? detailText(isNarrowed) : detailText;
    const all = (byName ? byName.sorted(choices) : choices).map((choice) => ({
      ...choice, isChosen: chosen.has(choice.key), place: placeOf(choice, chosen), onPick: (event) => onPick(choice, event),
    }));
    const others = all.filter(({ place }) => place === "other");
    const isTree = choices.some(({ depth }) => depth !== undefined);
    let rows = all;
    if (isNarrowed) // The count of a level above would include what is not chosen.
      rows = all.filter(({ place }) => place !== "other").map((row) => (row.place === "above" ? { ...row, count: null } : row));
    else if (chosen.size && !isTree)
      rows = [...all.filter(({ isChosen }) => isChosen), ...others];
    const nodes = rows.length ? draw(rows) : whenEmpty();
    if (chosen.size && others.length)
      nodes.splice(isNarrowed ? nodes.length : isTree ? 0 : rows.length - others.length, 0, narrowing.button());
    list.classList.toggle("has-choice", chosen.size > 0);
    keepingFocus(list, () => list.replaceChildren(...nodes));
  }

  return { node, render, showOthers: () => narrowing.open(true), clearSearch: () => { search.value = ""; } };
}

const leadsTo = (path, longer) => path.length < longer.length && path.every((value, index) => longer[index] === value);

// Where a choice stands to the chosen ones: "chosen", in a tree "above" or "below" one of them, or "other".
function placeOf({ key, value }, chosen) {
  if (chosen.has(key))
    return "chosen";
  if (!Array.isArray(value))
    return "other";
  const paths = [...chosen.values()];
  if (paths.some((path) => leadsTo(value, path)))
    return "above";
  return paths.some((path) => leadsTo(path, value)) ? "below" : "other";
}

// Choices of a flat list. A chosen value that the other filters exclude stays in it, so it can be switched off.
// missingCount: 0 if the rows are complete, null if they are cut and the count is not known.
export function valueChoices(rows, selected, missingCount) {
  const listed = new Set(rows.map(({ value }) => String(value)));
  const missing = [...selected].filter(([key]) => !listed.has(key)).map(([, value]) => ({ value, count: missingCount }));
  return [...missing, ...rows].map(({ value, count }) => ({ key: String(value), value, label: String(value), count }));
}

// Rows with a path and a count as a tree: the children of every chosen path, and of the levels above it, are listed.
// A chosen path that the other filters exclude stays with zero.
export function treeChoices(found, selected) {
  const chosenPaths = [...selected.values()];
  const rows = [...found, ...chosenPaths.map((path) => ({ path, count: 0 }))];
  const level = (parent) => {
    const depth = parent.length;
    const counts = new Map();
    for (const { path, count } of rows)
      if (path[depth] && parent.every((value, index) => path[index] === value))
        counts.set(path[depth], (counts.get(path[depth]) ?? 0) + count);
    return [...counts].sort((left, right) => right[1] - left[1]).flatMap(([label, count]) => {
      const path = [...parent, label];
      const isOpen = chosenPaths.some((chosen) => path.every((value, index) => chosen[index] === value));
      return [{ key: pathKey(path), value: path, label, count, depth }, ...(isOpen ? level(path) : [])];
    });
  };
  return level([]);
}
