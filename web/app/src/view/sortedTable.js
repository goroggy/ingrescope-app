// Tables that are sorted by a click on a heading: first upwards, then downwards, then in the usual order again.
// The rows are always asked for anew, because a table may show only the first ones of many.
import { element } from "./dom.js";
import { keepingFocus } from "./picker.js";
import { createRefresher } from "./refresher.js";

// What a table is sorted by: { key, isDescending }, or null. A page keeps it while its filters change.
export function createSorting() {
  let current = null;
  return {
    current: () => current,
    clear: () => { current = null; },
    toggle: (key) => {
      if (current?.key !== key)
        current = { key, isDescending: false };
      else
        current = current.isDescending ? null : { key, isDescending: true };
    },
  };
}

// A part of a page that sorts itself. draw(rows, sort) returns its nodes and hands sort on to table() in dom.js.
export function sortedPart({ sorting, rows, load, draw, onError }) {
  const node = element("div", { class: "sorted-part" });
  const refresh = createRefresher({ load: () => load(sorting.current()), render: show, onError });
  const sort = { current: sorting.current, pick: (key) => { sorting.toggle(key); refresh(); } };
  function show(found) {
    keepingFocus(node, () => node.replaceChildren(...[draw(found, sort)].flat().filter((part) => part !== null)));
  }
  show(rows);
  return node;
}
