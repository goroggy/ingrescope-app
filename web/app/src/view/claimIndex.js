// A short list of the health claims on the page: one line for each, under its status. A click leads to the full claim.
import { element, formatCount } from "./dom.js";
import { CLAIM_STATUSES } from "./healthClaims.js";
import { createBackButton } from "./picker.js";

// cards: the node that holds the full claims.
export function createClaimIndex(cards) {
  let current = null; // the code of the claim that was opened last
  const detail = element("span", { class: "note" });
  const list = element("div", { class: "list", role: "group", "aria-label": "List of the claims" });
  const node = element("section", { class: "panel filter claim-index", "aria-label": "List of the claims", hidden: true },
    element("h2", {}, "List of the claims ", detail), list);
  const back = createBackButton(node, "[aria-current='true']");
  back.hidden = true;

  function mark() {
    for (const line of list.querySelectorAll(".claim-line"))
      line.setAttribute("aria-current", String(line.dataset.key === current));
    for (const card of cards.querySelectorAll(".claim"))
      card.classList.toggle("current", card.dataset.claim === current);
  }

  function open(code) {
    current = code;
    mark();
    cards.querySelector(`[data-claim="${code}"]`).scrollIntoView({ block: "start" });
  }

  const lineOf = ({ claim_code: code, claim_text: text }) => element("button", {
    type: "button", class: "claim-line", "data-key": code, title: text, onclick: () => open(code),
  }, element("span", {}, text));

  return {
    node, back,
    // claims: the ones whose cards are drawn, in the same order; none hides the list.
    render: (claims) => {
      node.hidden = back.hidden = claims.length === 0;
      detail.textContent = formatCount(claims.length);
      const top = list.scrollTop;
      list.replaceChildren(...Object.entries(CLAIM_STATUSES).flatMap(([status, label]) => {
        const lines = claims.filter((claim) => claim.claim_status === status).map(lineOf);
        return lines.length ? [element("h3", { class: `claim-status ${status}` }, `${label} (${formatCount(lines.length)})`), ...lines] : [];
      }));
      list.scrollTop = top;
      if (!claims.some((claim) => claim.claim_code === current))
        current = null;
      mark();
    },
  };
}
