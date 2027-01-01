// A search box, a list of choices with counts, and titled panels to hold them. Filters are in filterList.js.
import { element, formatCount } from "./dom.js";

const SEARCH_DELAY = 150;

export function searchBox(label, onSearch, placeholder = label) {
  let timer;
  const search = () => { clearTimeout(timer); onSearch(input.value.trim()); };
  const input = element("input", {
    type: "search", placeholder, "aria-label": label,
    oninput: () => { clearTimeout(timer); timer = setTimeout(search, SEARCH_DELAY); },
    onclear: search, // from the filter bar
  });
  return input;
}

// choices: { key, label, count, lead, mark, depth, expander, isChosen, onPick }; a count of null shows nothing.
export const choiceRows = (choices) => choices.map(({ key, label, count, lead = null, mark = null, depth = 0, expander = null, isChosen, onPick }) => {
  const indent = depth * 14;
  const button = element("button", {
    type: "button", class: "choice", "data-key": key, "aria-pressed": String(isChosen), onclick: onPick,
    style: indent && !expander ? `padding-left:${6 + indent}px` : null,
  }, lead, element("span", { class: "label" }, mark, label),
  element("span", { class: "count" }, count === null ? "" : formatCount(count)));
  return expander ? element("div", { class: "row", style: `padding-left:${indent}px` }, expander, button) : button;
});

// A choice narrows its own list as well: only what is chosen stays, and a button brings the other options back.
// A plain pick closes them, an adding pick and a search open them.
export function createNarrowing(redraw) {
  let isOpen = false;
  return {
    isNarrowed: (hasChoice) => {
      isOpen &&= hasChoice;
      return hasChoice && !isOpen;
    },
    open: (isWanted) => { isOpen = isWanted; },
    button: () => element("button", {
      type: "button", class: "other-options", "data-key": "other-options", "aria-expanded": String(isOpen),
      onclick: () => { isOpen = !isOpen; redraw(); },
    }, isOpen ? "Hide other options" : "Show other options"),
  };
}

export const choiceList = (label, choices) => element("div", { class: "list", role: "group", "aria-label": label }, choiceRows(choices));

export const toggleChip = (key, label, isOn, onToggle, mark = null) => element("button", {
  type: "button", class: "chip", "data-key": key, "aria-pressed": String(isOn), onclick: onToggle,
}, mark, label);

// Redraws the content; the control with the same key gets the keyboard focus back.
export function keepingFocus(container, redraw) {
  const focusedKey = container.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  redraw();
  if (focusedKey !== undefined)
    [...container.querySelectorAll("[data-key]")].find((node) => node.dataset.key === focusedKey)?.focus({ preventScroll: true });
}

// Replaces the content but keeps the scroll position of the list inside and the keyboard focus.
export function replaceKeepingPlace(container, ...children) {
  const top = container.querySelector(".list, .scroll")?.scrollTop;
  keepingFocus(container, () => {
    container.replaceChildren(...children);
    if (top)
      container.querySelector(".list, .scroll").scrollTop = top;
  });
}

// A titled panel with an optional search box that survives the redrawing of its content. order: from createNameOrder or createNameToggle, or null.
export function createPanel(title, { search, onSearch, className = "", order = null } = {}) {
  const detail = element("span", { class: "note" });
  const content = element("div", { class: "panel-content" });
  const box = search ? searchBox(search, onSearch) : null;
  const node = element("section", { class: `panel filter ${className}`, "aria-label": title },
    element("div", { class: "head" }, element("h2", {}, `${title} `, detail), order && order.button), box, order?.letterRow ?? null, content);
  order?.watch?.(content);
  return {
    node,
    clearSearch: () => { box.value = ""; },
    render: (children, detailText = "") => {
      detail.textContent = detailText;
      replaceKeepingPlace(content, ...[children].flat());
    },
  };
}

// On a narrow screen, where a list and what it opens do not fit beside each other: back to the row that was opened.
export const createBackButton = (listNode, rowSelector) => element("button", {
  type: "button", class: "back-to-list",
  onclick: () => {
    const row = listNode.querySelector(rowSelector);
    (row ?? listNode).scrollIntoView({ block: row ? "center" : "start" });
    row?.focus({ preventScroll: true });
  },
}, "↑ Back to list");

// The data sheet of what is picked in a list. It stands beside the list, and on a narrow screen below it, where a button leads back to the picked row.
// listNode: the panel of the list.
export function createSheet(card, listNode) {
  const node = element("div", { class: "sheet" }, createBackButton(listNode, PICKED_ROW), card);
  return {
    node,
    // On a narrow screen: bring the sheet into view after a pick.
    reveal: () => {
      if (node.getBoundingClientRect().top > window.innerHeight * 0.4)
        node.scrollIntoView({ block: "start" });
    },
  };
}
const PICKED_ROW = ":is(.choice, .bar, .text-button)[aria-pressed='true']";

// The list changes its width when a sheet opens or closes, and with it the height of its rows. The row of this key stays where it was.
export async function keepingRowInPlace(container, key, change) {
  const placeOf = () => {
    const scroller = container.querySelector(".list, .scroll");
    const row = scroller?.querySelector(`[data-key="${key}"]`);
    return row ? { scroller, height: scroller.clientHeight, top: row.getBoundingClientRect().top - scroller.getBoundingClientRect().top } : null;
  };
  const before = placeOf();
  await change();
  const after = placeOf();
  if (before && after && before.top >= 0 && before.top < before.height)
    after.scroller.scrollTop += after.top - before.top;
}
