// Shows the page named in the address ("#/food", "#/ingredient/42"). A page is built, and its tables loaded, on first use.
import { openDatabase } from "./data/database.js";
import { element } from "./view/dom.js";
import "./view/style.css";

const PAGES = {
  start: { title: "Start", module: () => import("./pages/start.js") },
  food: { title: "Foods", module: () => import("./pages/food.js") },
  ingredient: { title: "Ingredients", module: () => import("./pages/ingredient.js") },
  supplements: { title: "US Supplements", module: () => import("./pages/supplements.js") },
  claims: { title: "EU Health Claims", module: () => import("./pages/claims.js") },
  allergens: { title: "Allergens", module: () => import("./pages/allergens.js") },
  cosmetics: { title: "EU Cosmetic Ingredients", module: () => import("./pages/cosmetics.js") },
  sources: { title: "Sources", module: () => import("./pages/sources.js") },
};
const message = document.getElementById("message");
const navigation = document.getElementById("navigation");
const filterBar = document.getElementById("filter-bar");
const built = new Map();
let database;
let currentName;

function readAddress() {
  const [name, argument] = location.hash.replace(/^#\/?/, "").split("/");
  return { name: name || "start", argument };
}

function showMessage(text) {
  message.hidden = !text;
  message.textContent = text;
}

function showError(error) {
  console.error(error);
  showMessage(`Something went wrong. ${error.message}`);
}

async function buildPage(name) {
  const page = await PAGES[name].module();
  const tables = page.tables(database);
  if (!database.isLoaded(tables))
    showMessage(`Loading ${database.size(tables).toFixed(1)} MB of data…`);
  await database.load(tables);
  const container = element("main", { class: "page", id: `page-${name}`, hidden: true });
  document.getElementById("pages").append(container);
  try {
    return { container, view: await page.create(container, { database, onError: showError }) };
  } catch (error) {
    container.remove();
    throw error;
  }
}

async function showAddress() {
  const { name, argument } = readAddress();
  if (!Object.hasOwn(PAGES, name))
    return showError(new Error(`There is no page called "${name}".`));
  const isOtherPage = name !== currentName;
  currentName = name;
  document.title = name === "start" ? "IngreScope" : `${PAGES[name].title} · IngreScope`;
  for (const item of navigation.children)
    item.toggleAttribute("aria-current", item.getAttribute("href") === `#/${name}`);
  if (isOtherPage) {
    filterBar.replaceChildren();
    for (const node of document.getElementById("pages").children)
      node.hidden = true;
  }
  showMessage(isOtherPage ? "Loading…" : "");
  try {
    if (!built.has(name))
      built.set(name, buildPage(name).catch((error) => { built.delete(name); throw error; }));
    const { container, view } = await built.get(name);
    if (name !== currentName)
      return; // The reader has moved on while this page was loading.
    showMessage("");
    container.hidden = false;
    if (view.filterBar && !filterBar.contains(view.filterBar))
      filterBar.replaceChildren(view.filterBar);
    if (isOtherPage)
      window.scrollTo(0, 0);
    await view.show(argument);
    performance.mark("ready", { detail: name });
  } catch (error) {
    if (name !== currentName)
      return;
    // What stands there belongs to the page before, not to the address that failed.
    for (const node of document.getElementById("pages").children)
      node.hidden = true;
    filterBar.replaceChildren();
    showError(error);
  }
}

navigation.append(...Object.entries(PAGES).map(([name, { title }]) => element("a", { href: `#/${name}` }, title)));
try {
  database = await openDatabase();
  window.addEventListener("hashchange", showAddress);
  await showAddress();
} catch (error) {
  showError(error);
}
