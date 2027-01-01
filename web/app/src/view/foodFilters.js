// The seven filters that describe the food: flat lists and expandable taxon trees, each with a search box.
import { FOOD_DIMENSIONS, dimensionTree, foodsPassing } from "../model/filters.js";
import { element, note } from "./dom.js";
import { createFilterList } from "./filterList.js";

// getSelection: the current selection of the page; onChange: takes the key of a filter and what is chosen in it.
export function createFoodFilters(container, getSelection, onChange, whenEmpty) {
  const panels = FOOD_DIMENSIONS.map((dimension) => createDimensionFilter(dimension, getSelection, onChange, whenEmpty));
  container.append(...panels.map((panel) => panel.node));
  return ({ selection, reachableFoods }) => {
    for (const { dimension, render } of panels)
      render(foodsPassing(reachableFoods, selection, dimension.key));
  };
}

function createDimensionFilter(dimension, getSelection, onChange, whenEmpty) {
  const isTree = dimension.columns.length > 1;
  const expanded = new Set();
  const selected = () => getSelection()[dimension.key];
  let tree = [];
  let hasFoods = false;
  let search = "";
  const list = createFilterList(dimension.label, {
    selected, whenEmpty: () => (hasFoods && !search ? [note("Not recorded for these foods.")] : whenEmpty()),
    onChange: (chosen) => onChange(dimension.key, chosen),
    onSearch: (text) => { search = text.toLowerCase(); draw(); }, attributes: { "data-filter": dimension.key },
  });

  // A chosen value that the other filters exclude stays in the list with zero, so it can be switched off.
  function withChosen(nodes) {
    const listed = new Set();
    const collect = (item) => { listed.add(item.key); item.children.forEach(collect); };
    nodes.forEach(collect);
    const missing = [...selected()].filter(([key]) => !listed.has(key))
      .map(([key, path]) => ({ key, path, label: path.at(-1), foodCount: 0, children: [] }));
    return [...missing, ...nodes];
  }

  function matching(nodes) {
    if (!search)
      return nodes;
    return nodes.flatMap((item) => {
      const children = matching(item.children);
      return item.label.toLowerCase().includes(search) || children.length || selected().has(item.key) ? [{ ...item, children }] : [];
    });
  }

  // The levels above a chosen item are always open, or it would be out of sight.
  const isAboveChosen = ({ path }) => [...selected().values()].some((chosen) =>
    path.length < chosen.length && path.every((value, level) => chosen[level] === value));

  function expander(item, isOpen) {
    if (!item.children.length)
      return element("span", { class: "expander" });
    return element("button", {
      type: "button", class: "expander", "data-key": `expand ${item.key}`, "aria-expanded": String(isOpen), "aria-label": `Expand ${item.label}`,
      disabled: isAboveChosen(item),
      onclick: () => { expanded.delete(item.key) || expanded.add(item.key); draw(); },
    }, isOpen ? "▾" : "▸");
  }

  function choices(nodes, depth) {
    return nodes.flatMap((item) => {
      const isOpen = search !== "" || expanded.has(item.key) || isAboveChosen(item);
      return [{
        key: item.key, value: item.path, label: item.label, count: dimension.isFoodItself ? null : item.foodCount,
        ...(isTree ? { depth, expander: expander(item, isOpen) } : {}),
      }, ...(isOpen ? choices(item.children, depth + 1) : [])];
    });
  }

  const draw = () => list.render(choices(matching(withChosen(tree)), 0));

  return { dimension, node: list.node, render: (foods) => { hasFoods = foods.length > 0; tree = dimensionTree(foods, dimension); draw(); } };
}
