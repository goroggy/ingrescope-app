// The "A–Z" button of a list, the letters that jump to a place in it, and the further rows that come while scrolling down.
import { NO_LETTER, USUAL_ORDER } from "../data/nameOrder.js";
import { element, formatCount, shownOf } from "./dom.js";

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz", NO_LETTER];
const LARGEST_STEP = 1200;
const SCROLLERS = ".list, .scroll, .claim-list";
const shownLetter = (letter) => (letter === NO_LETTER ? "#" : letter.toUpperCase());

const nameOrderButton = (title, onToggle) => element("button", {
  type: "button", class: "chip by-name", "aria-pressed": "false", "aria-label": `Sort ${title} by name`, title: "Sort by name", onclick: onToggle,
}, "A–Z");

// For a list whose rows are all there, so that it can sort them by itself.
export function createNameToggle(title, onChange) {
  let isOn = false;
  const button = nameOrderButton(title, () => {
    isOn = !isOn;
    button.setAttribute("aria-pressed", String(isOn));
    onChange();
  });
  return { button, sorted: (choices) => (isOn ? choicesByName(choices) : choices) };
}

// onChange: asks for the rows anew with current(). onStart: before that, after a click on the button or on a letter.
export function createNameOrder(title, onChange, onStart = () => {}) {
  let order = USUAL_ORDER;
  let container = null;
  let shownCount = 0;
  const button = nameOrderButton(title, () => start({ ...USUAL_ORDER, isByName: !order.isByName }));
  const letterButtons = LETTERS.map((letter) => element("button", {
    type: "button", "data-letter": letter, onclick: () => start({ ...USUAL_ORDER, isByName: true, from: order.from === letter ? null : letter }),
  }, shownLetter(letter)));
  const letterRow = element("div", { class: "letters", role: "group", "aria-label": `${title} from a letter on`, hidden: true }, letterButtons);

  function toTop() {
    const scroller = container.matches(SCROLLERS) ? container : container.querySelector(SCROLLERS);
    if (scroller)
      scroller.scrollTop = 0;
  }

  function start(next) {
    order = next;
    button.setAttribute("aria-pressed", String(order.isByName));
    toTop();
    onStart();
    onChange();
  }

  // A list that gets shorter also sends this event, but then it stands at its top.
  function onScroll({ target }) {
    const isNearEnd = target.scrollTop > 0 && target.scrollTop + target.clientHeight > target.scrollHeight - 2 * target.clientHeight;
    if (!target.matches(SCROLLERS) || !isNearEnd || shownCount < order.limit)
      return;
    order = { ...order, limit: order.limit + Math.min(order.limit, LARGEST_STEP) };
    onChange();
  }

  return {
    button, letterRow,
    current: () => order,
    // node: what holds the list; the list itself may be drawn anew.
    watch: (node) => { container = node; node.addEventListener("scroll", onScroll, { capture: true, passive: true }); },
    // After a change of the filters the list starts at its top again, in the same order.
    filterChanged: () => { order = { ...USUAL_ORDER, isByName: order.isByName }; toTop(); },
    // Back to the usual order, without asking for the rows.
    leave: () => { order = USUAL_ORDER; button.setAttribute("aria-pressed", "false"); toTop(); },
    render: ({ rows, letters }) => {
      shownCount = rows.length;
      letterRow.hidden = letters.length === 0;
      const counts = new Map(letters.map(({ letter, count }) => [letter, count]));
      for (const node of letterButtons) {
        const { letter } = node.dataset;
        node.disabled = !counts.has(letter);
        node.setAttribute("aria-pressed", String(order.from === letter));
        node.title = `${letter === NO_LETTER ? "Names without a letter" : shownLetter(letter)}: ${formatCount(counts.get(letter) ?? 0)}`;
      }
    },
    // Beside the title of the list.
    shownText: (rows) => (order.from === null || !rows.length ? shownOf(rows)
      : `${formatCount(rows[0].match_count)}, from ${shownLetter(order.from)}`),
  };
}

// Sorts choices that are all there. A choice of a tree stays below the level that holds it.
export function choicesByName(choices) {
  const branches = [];
  for (const choice of choices)
    if (branches.length && choice.depth > branches[0].choice.depth)
      branches.at(-1).below.push(choice);
    else
      branches.push({ choice, below: [] });
  return branches
    .sort((left, right) => String(left.choice.label).localeCompare(String(right.choice.label), "en"))
    .flatMap(({ choice, below }) => [choice, ...choicesByName(below)]);
}
