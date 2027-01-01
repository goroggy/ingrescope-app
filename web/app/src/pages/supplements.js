// The US Supplements page: ingredient names as they stand on the labels, their doses and products.
import { USUAL_ORDER } from "../data/nameOrder.js";
import { SUPPLEMENT_TABLES, createSupplementQueries } from "../data/supplementQueries.js";
import {
  creditedPicture, element, factList, formatCount, formatQuantity, formatRange, heading, link, note, numberCell, proteinPicture, pubmedSearch, shownOf,
  substanceLink, table, tableRow, wikipediaText, wordFor,
} from "../view/dom.js";
import { supplementSourceSection, withPictures } from "../view/cosmeticSources.js";
import { choiceTags, createFilterBar } from "../view/filterBar.js";
import { createFilterList, valueChoices } from "../view/filterList.js";
import { structurePicture } from "../view/ingredientCard.js";
import { createNameOrder } from "../view/nameOrder.js";
import { choiceList, createPanel, createSheet, keepingRowInPlace } from "../view/picker.js";
import { createPickedItem, withPicked } from "../view/pickedItem.js";
import { createRefresher } from "../view/refresher.js";
import { createSorting, sortedPart } from "../view/sortedTable.js";

export const tables = (database) => [...SUPPLEMENT_TABLES, ...(database.has("food_picture") ? ["food_picture"] : [])];

const noFilter = () => ({ search: "", category: new Map(), family: new Map(), brand: new Map(), product: "" });
const PRODUCT_HEADINGS = [
  { label: "Brand", key: "brand" }, { label: "Product", key: "product" }, { label: "Dose", key: "dose" }, { label: "Unit", key: "unit" }, "Label",
];
const labelPage = (id) => `https://dsld.od.nih.gov/label/${id}`;

function renderCard(container, { detail, matchingProductCount, products, protein, article, sources, loadProducts }, productSorting, onError) {
  const dose = detail.typical_dose_median === null ? null
    : `${formatQuantity(detail.typical_dose_median)} ${detail.dose_unit} (median); ${formatRange(detail.typical_dose_min, detail.typical_dose_max)}`;
  container.replaceChildren(
    element("section", { class: "panel identity" },
      element("div", {},
        element("h1", {}, detail.label_name),
        factList([
          ["Category", detail.category], ["Ingredient group", detail.ingredient_group], ["Species", detail.species],
          ["Substance", substanceLink(detail)],
          ["Literature", detail.substance_id === null ? null : pubmedSearch(detail)],
          ["Chemical family", [detail.chem_superclass, detail.chem_class].filter(Boolean).join(" › ")],
          ["Typical dose on labels", dose], [wordFor(detail.product_count, "Product"), matchingProductCount === detail.product_count ? formatCount(detail.product_count)
            : `${formatCount(matchingProductCount)} of ${formatCount(detail.product_count)} match the filters`],
        ]),
        article ? wikipediaText(article) : null),
      detail.picture_file === null ? null : creditedPicture({
        url: `./substance-pictures/${detail.picture_file}`, alternative: `Botanical drawing of ${detail.species}`, creator: detail.picture_creator,
        license: detail.picture_license, licenseUrl: null, sourceUrl: detail.picture_page_url, changes: "reduced in size",
      }),
      protein ? proteinPicture(protein, detail.label_name) : null,
      detail.pubchem_cid === null || protein ? null : structurePicture(detail)),
    sources.length ? element("section", { class: "panel" }, supplementSourceSection(sources)) : "",
    element("section", { class: "panel section" },
      heading("Products and doses", shownOf(products)),
      products.length
        ? sortedPart({
          sorting: productSorting, rows: products, load: loadProducts, onError,
          draw: (rows, sort) => table(PRODUCT_HEADINGS, rows.map((row) => tableRow(
            row.brand_name, row.product_name, numberCell(row.dose_quantity === null ? null : formatQuantity(row.dose_quantity)),
            row.dose_unit, link(labelPage(row.label_id), "NIH label"))), sort),
        })
        : note("No product that matches the brand and name filters contains it.")),
    note("Label statements are the manufacturers'. NIH does not verify them, and a listed product is not endorsed."),
  );
}

export async function create(container, { database, onError }) {
  const queries = createSupplementQueries(database);
  const picked = createPickedItem("supplements");
  const productSorting = createSorting();
  let filter = noFilter();
  let brandSearch = "";
  let pickedName = null;

  const notRecorded = () => [note(picked.id() === null ? "Nothing matches." : "Not recorded for this ingredient.")];
  const order = createNameOrder("Ingredients on labels", () => refresh());
  const brandOrder = createNameOrder("Brand", () => refresh(), () => brandPanel.showOthers());
  const categoryPanel = createFilterList("Category", { selected: () => filter.category, onChange: (category) => change({ category }), hasNameOrder: true });
  const familyPanel = createFilterList("Chemical family", {
    selected: () => filter.family, onChange: (family) => change({ family }), hasNameOrder: true, whenEmpty: notRecorded,
  });
  const brandPanel = createFilterList("Brand", {
    selected: () => filter.brand, onChange: (brand) => change({ brand }), order: brandOrder,
    onSearch: (text) => { brandSearch = text; brandOrder.filterChanged(); refresh(); },
  });
  const listPanel = createPanel("Ingredients on labels", {
    search: "Ingredient", onSearch: (search) => change({ search }), className: "tall", order,
  });
  const productPanel = createPanel("Product name", {
    search: "Products that contain…", onSearch: (product) => change({ product }), className: "short",
  });
  const card = element("div", { class: "card" });
  const sheet = createSheet(card, listPanel.node);
  container.append(element("div", { class: "picker-grid" },
    element("div", { class: "filters" }, categoryPanel.node, familyPanel.node, brandPanel.node),
    element("div", { class: "filters list-first" }, productPanel.node, listPanel.node), sheet.node));

  const filterBar = createFilterBar(container, {
    tags: () => [
      ...(picked.id() === null || pickedName === null ? [] : [{ label: pickedName, onRemove: release }]),
      ...choiceTags(filter.category, (category) => change({ category })),
      ...choiceTags(filter.family, (family) => change({ family })),
      ...choiceTags(filter.brand, (brand) => change({ brand })),
    ],
    onReset: () => { clearFilters(); release(); },
  });

  function clearFilters() {
    filter = noFilter();
    brandSearch = "";
    order.filterChanged();
    brandOrder.filterChanged();
    for (const panel of [listPanel, productPanel, brandPanel])
      panel.clearSearch();
  }

  function release() {
    picked.clear();
    return refresh();
  }

  function change(part) {
    filter = { ...filter, ...part };
    picked.filterChanged();
    order.filterChanged();
    brandOrder.filterChanged();
    return refresh();
  }

  async function pick(id) {
    picked.toggle(id);
    await keepingRowInPlace(listPanel.node, id, refresh);
    if (picked.id() !== null)
      sheet.reveal();
  }

  // A species has its plate in the card already.
  async function sourcesOf(detail) {
    const sources = await withPictures(database, await queries.sources(detail.supplement_id));
    return detail.picture_file === null ? sources : sources.map((source) => ({ ...source, picture: null }));
  }

  const refresh = createRefresher({
    load: async () => {
      const asked = picked.id();
      if (asked !== null && !await queries.passes({ ...filter, id: asked }) && picked.exclude(asked))
        clearFilters();
      // The picked ingredient narrows the other lists, but not its own.
      const pickedId = picked.id();
      const narrowed = { ...filter, id: pickedId };
      const [categories, families, brands, found, pickedOnly] = await Promise.all([
        queries.categories(narrowed), queries.families(narrowed), queries.brands(narrowed, brandSearch, brandOrder.current()),
        queries.list({ ...filter, id: null }, order.current()),
        pickedId === null ? null : queries.list(narrowed, USUAL_ORDER),
      ]);
      // A picked ingredient that the filters exclude has been let go above, so it has a row.
      const pickedRow = pickedOnly?.rows[0] ?? null;
      const lists = { categories, families, brands, found, pickedRow };
      const cardRow = pickedRow ?? found.rows[0]; // without a pick the card shows the first one
      const id = cardRow?.supplement_id;
      if (id === undefined)
        return lists;
      const filterNow = filter;
      const loadProducts = (sort) => queries.products(id, filterNow, sort);
      const [detail, products] = await Promise.all([queries.detail(id), loadProducts(productSorting.current())]);
      if (!detail)
        throw new Error(`There is no supplement ingredient number ${id}.`);
      return { ...lists, detail, matchingProductCount: cardRow.product_count, products, loadProducts, protein: await queries.protein(detail),
        article: await queries.article(detail), sources: await sourcesOf(detail) };
    },
    render: ({ categories, families, brands, found, pickedRow, detail, matchingProductCount, products, protein, article, sources, loadProducts }) => {
      const { rows } = found;
      order.render(found);
      brandOrder.render(brands);
      pickedName = pickedRow?.label_name ?? null;
      filterBar.update();
      categoryPanel.render(valueChoices(categories, filter.category, 0));
      familyPanel.render(valueChoices(families, filter.family, 0));
      brandPanel.render(valueChoices(brands.rows, filter.brand, null), (isNarrowed) => (isNarrowed ? formatCount(filter.brand.size) : brandOrder.shownText(brands.rows)));
      listPanel.render(choiceList("Ingredients; the number is the number of products", withPicked(rows, pickedRow, "supplement_id").map((row) => ({
        key: String(row.supplement_id), label: row.label_name, count: row.product_count,
        isChosen: row.supplement_id === pickedRow?.supplement_id, onPick: () => pick(row.supplement_id),
      }))), order.shownText(rows));
      if (detail)
        renderCard(card, { detail, matchingProductCount, products, protein, article, sources, loadProducts }, productSorting, onError);
      else
        card.replaceChildren(note("Nothing matches these filters."));
    },
    onError,
  });

  return {
    filterBar: filterBar.node,
    show: async (id) => {
      if (id)
        picked.open(Number(id));
      await refresh();
      if (id)
        sheet.reveal();
    },
  };
}
