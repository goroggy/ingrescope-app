// Horizontal bars with the value beside them; each bar can be picked.
import { element, formatCount } from "./dom.js";

export function barRows(rows) {
  const largest = Math.max(...rows.map((row) => row.count));
  return rows.map(({ key, label, count, isChosen, onPick }) =>
    element("button", {
      type: "button", class: "bar", "data-key": key, "aria-pressed": String(isChosen), onclick: onPick,
      title: `${label}: ${formatCount(count)}`,
    },
    element("span", { class: "label" }, label),
    element("span", { class: "track" }, element("span", { class: "fill", style: `width:${count ? (100 * count) / largest : 0}%` })),
    element("span", { class: "count" }, formatCount(count))));
}

export const barList = (label, rows) => element("div", { class: "bars", role: "group", "aria-label": label }, barRows(rows));
