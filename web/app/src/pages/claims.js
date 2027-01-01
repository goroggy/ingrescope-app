// The EU Health Claims page: the whole EU register, also the claims on foods and plants that no ingredient is linked to.
import { CLAIM_TABLES, createClaimQueries } from "../data/claimQueries.js";
import { createClaimIndex } from "../view/claimIndex.js";
import { element, formatCount, note, shownOf } from "../view/dom.js";
import { choiceTags, createFilterBar } from "../view/filterBar.js";
import { createFilterList, valueChoices } from "../view/filterList.js";
import { CLAIM_STATUSES, basisText, claimList, claimNotice } from "../view/healthClaims.js";
import { createNameOrder } from "../view/nameOrder.js";
import { searchBox } from "../view/picker.js";
import { createRefresher } from "../view/refresher.js";

export const tables = () => CLAIM_TABLES;

const noFilter = () => ({ search: "", status: new Map(), basis: new Map(), subject: new Map() });
const statusText = (status) => CLAIM_STATUSES[status];
const labelled = (choices, labelOf) => choices.map((choice) => ({ ...choice, label: labelOf(choice.value) }));

export async function create(container, { database, onError }) {
  const queries = await createClaimQueries(database);
  const [{ snapshot_date: snapshotDate }] = await database.query("SELECT DISTINCT snapshot_date FROM health_claim");
  let filter = noFilter();

  const statusPanel = createFilterList("Status", {
    selected: () => filter.status, onChange: (status) => change({ status }), className: "natural",
  });
  const basisPanel = createFilterList("Kind of claim", {
    selected: () => filter.basis, onChange: (basis) => change({ basis }), className: "natural",
  });
  const subjectOrder = createNameOrder("Claim about", () => refresh(), () => subjectPanel.showOthers());
  const claimOrder = createNameOrder("EU health claims", () => refresh()); // only for the further rows
  const subjectPanel = createFilterList("Claim about", {
    selected: () => filter.subject, onChange: (subject) => change({ subject }), className: "tall", order: subjectOrder,
  });
  const list = element("div", { class: "claim-list", tabindex: "0" });
  claimOrder.watch(list);
  const index = createClaimIndex(list);
  const listDetail = element("span", { class: "note" });
  container.append(element("div", { class: "picker-grid two claims-page" },
    element("div", { class: "filters" }, statusPanel.node, basisPanel.node, subjectPanel.node, index.node),
    element("section", { class: "panel filter tall" }, element("h2", {}, "EU health claims ", listDetail),
      searchBox("Claim, nutrient, food or ingredient", (search) => change({ search })),
      claimNotice(snapshotDate),
      note("Not in the register, so not here: claims still being assessed, the plant claims on hold, and nutrition claims such as “source of”."),
      index.back, list)));

  const filterBar = createFilterBar(container, {
    tags: () => [
      ...choiceTags(filter.status, (status) => change({ status }), statusText),
      ...choiceTags(filter.basis, (basis) => change({ basis }), basisText),
      ...choiceTags(filter.subject, (subject) => change({ subject })),
    ],
    onReset: () => change(noFilter()),
  });

  function change(part) {
    filter = { ...filter, ...part };
    subjectOrder.filterChanged();
    claimOrder.filterChanged();
    return refresh();
  }

  const refresh = createRefresher({
    load: async () => {
      const [statuses, bases, subjects, rows] = await Promise.all([
        queries.statuses(filter), queries.bases(filter), queries.subjects(filter, subjectOrder.current()), queries.list(filter, claimOrder.current())]);
      return { statuses, bases, subjects, rows };
    },
    render: ({ statuses, bases, subjects, rows }) => {
      filterBar.update();
      statusPanel.render(labelled(valueChoices(statuses, filter.status, 0), statusText));
      basisPanel.render(labelled(valueChoices(bases, filter.basis, 0), basisText));
      subjectOrder.render(subjects);
      claimOrder.render({ rows, letters: [] });
      subjectPanel.render(valueChoices(subjects.rows, filter.subject, null),
        (isNarrowed) => (isNarrowed ? formatCount(filter.subject.size) : subjectOrder.shownText(subjects.rows)));
      listDetail.textContent = shownOf(rows);
      const top = list.scrollTop;
      list.replaceChildren(rows.length ? claimList(rows) : note("Nothing matches these filters."));
      list.scrollTop = top;
      index.render(filter.subject.size ? rows : []);
    },
    onError,
  });

  await refresh();
  return { filterBar: filterBar.node, show: async () => {} };
}
