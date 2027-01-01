"""Compares every text page with the data files: python tests/textpages.py [folder of the built app]

Works the amounts out again from the Parquet files, without the code that wrote the pages. Fails if an amount, a range, a unit, a number of
records or a source differs, if a page is missing or too many, if a doubtful, estimated or zero record got onto a page, or if a link leads nowhere.
"""
import json
import os
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree

import duckdb

sys.stdout.reconfigure(encoding="utf-8")
DIST = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TEST_SITE") or Path(__file__).parents[1] / "dist")
VOID = {"meta", "link", "base", "img", "br"}


class Page(HTMLParser):
    def __init__(self, text: str):
        super().__init__()
        self.links, self.ids, self.rows, self.sources = [], set(), [], {}
        self.base = self.canonical = self.description = self.app_id = self.source = None
        self.title = self.text = ""
        self.stack = []
        self.feed(text)

    def handle_starttag(self, tag, attributes):
        found = dict(attributes)
        if tag not in VOID:
            self.stack.append(tag)
        if "id" in found:
            self.ids.add(found["id"])
        if tag == "base":
            self.base = found["href"]
        elif tag == "meta" and found.get("name") == "description":
            self.description = found["content"]
        elif tag == "link" and found["rel"] == "canonical":
            self.canonical = found["href"]
        elif tag in ("a", "link"):
            self.links.append(found["href"])
            if found.get("class") == "open":
                self.app_id = int(found["href"].rsplit("/", 1)[1])
        elif tag == "img":
            self.links.append(found["src"])
        elif tag == "tr":
            self.rows.append([])
        elif tag == "td":
            self.rows[-1].append({"text": "", "notes": [], "links": []})
        elif tag == "li" and found.get("id", "").startswith("source-"):
            self.source = found["id"]
            self.sources[self.source] = ""
        if "td" in self.stack:
            if tag == "a":
                self.rows[-1][-1]["links"].append(found["href"])
            elif tag in ("div", "span", "p"):
                self.rows[-1][-1]["notes"].append("")

    def handle_endtag(self, tag):
        if tag == "li":
            self.source = None
        if tag not in VOID:
            assert self.stack.pop() == tag, f"{tag} is not closed in order"

    def handle_data(self, data):
        self.text += data
        if "title" in self.stack:
            self.title += data
        if self.source:
            self.sources[self.source] += data
        if "td" in self.stack:
            cell = self.rows[-1][-1]
            if self.stack[-1] in ("div", "span", "p"):
                cell["notes"][-1] += data
            else:
                cell["text"] += data


def number(text: str) -> float | None:
    return float(text.replace(",", "")) if text else None


def agrees(shown: float | None, value: float | None) -> bool:
    """A page shows four significant digits."""
    return shown is None and value is None if shown is None or value is None else abs(shown - value) <= abs(value) * 5.1e-4


problems: list[str] = []
connection = duckdb.connect()
for name in ("occurrence", "food", "substance", "source_reference"):
    connection.execute(f"CREATE VIEW {name} AS SELECT * FROM read_parquet('{(DIST / 'data' / name).as_posix()}.parquet')")
# The rule of the app, written down a second time: a recorded amount above zero without a doubt.
connection.execute("""CREATE TABLE shown AS SELECT *, coalesce(quantity_value, quantity_low) AS low, coalesce(quantity_value, quantity_high) AS high
    FROM occurrence WHERE status = 'quantified' AND doubt IS NULL AND NOT is_absent AND quantity_value IS DISTINCT FROM 0
    AND coalesce(quantity_value, quantity_high) > 0""")
held_back = set(json.loads((Path(__file__).parents[1] / "textpages" / "heldBack.json").read_text(encoding="utf-8"))["foods"])
# 100 g of a food cannot hold more than 100 g; 3 g are left for rounding and for other samples. Such a food has to be held back.
MAIN_COMPONENTS, MOST_GRAMS = ("water", "proteins", "fat", "carbohydrate", "ash"), 103
impossible = {name for (name,) in connection.execute(f"""SELECT food_name FROM (
        SELECT food_id, coalesce(median(quantity_value), min(low)) / 1000 AS grams FROM shown JOIN substance USING (substance_id)
        WHERE quantity_unit = 'mg/100 g' AND lower(substance_name) IN {MAIN_COMPONENTS} GROUP BY food_id, lower(substance_name)) JOIN food USING (food_id)
    GROUP BY food_name HAVING sum(grams) > {MOST_GRAMS}""").fetchall()}
# The same sum in another way: zeros count, and a range counts with its middle.
impossible |= {name for (name,) in connection.execute(f"""SELECT food_name FROM (
        SELECT food_id, median(coalesce(quantity_value, (quantity_low + quantity_high) / 2)) / 1000 AS grams
        FROM occurrence JOIN substance USING (substance_id) JOIN source_reference USING (reference_id)
        WHERE status = 'quantified' AND doubt IS NULL AND source_reference.kind <> 'none' AND quantity_unit = 'mg/100 g'
          AND lower(substance_name) IN {MAIN_COMPONENTS} AND coalesce(quantity_value, quantity_low + quantity_high) IS NOT NULL
        GROUP BY food_id, lower(substance_name)) JOIN food USING (food_id)
    GROUP BY food_name HAVING count(*) = {len(MAIN_COMPONENTS)} AND sum(grams) > {MOST_GRAMS}""").fetchall()}
if impossible != held_back:
    problems.append(f"impossible sums that are not held back: {sorted(impossible - held_back)}; held back without one: {sorted(held_back - impossible)}")
zeros = {(food, substance, unit, method): count for food, substance, unit, method, count in connection.execute("""
    SELECT food_id, substance_id, quantity_unit, analysis_method, count(*) FROM occurrence
    WHERE status = 'quantified' AND doubt IS NULL AND quantity_value = 0 GROUP BY ALL""").fetchall()}
connection.execute("DELETE FROM shown WHERE food_id IN (SELECT food_id FROM food WHERE food_name IN (SELECT unnest(?)))", [sorted(held_back)])
references = dict(connection.execute("SELECT reference_id, reference FROM source_reference").fetchall())
food_names = {number: name for number, name in connection.execute("SELECT food_id, food_name FROM food").fetchall() if name not in held_back}
expected: dict[tuple, list] = defaultdict(list)
for food, substance, unit, method, middle, low, high, count, ids in connection.execute("""
        SELECT food_id, substance_id, quantity_unit, analysis_method, median(quantity_value), min(low), max(high), count(*), list(DISTINCT reference_id)
        FROM shown GROUP BY ALL""").fetchall():
    row = (unit, method, middle, low, high, count, {references[i] for i in ids})
    expected["food", food].append((substance, *row))
    expected["ingredient", substance].append((food, *row))

pages = {path.parent.relative_to(DIST).as_posix() + "/": Page(path.read_text(encoding="utf-8"))
         for kind in ("food", "ingredient") for path in (DIST / kind).rglob("index.html")}
site = Page((DIST / "index.html").read_text(encoding="utf-8"))
entries = [node.text for node in ElementTree.parse(DIST / "sitemap.xml").iter() if node.tag.endswith("loc")]
home = min(entries, key=len)
if sorted(entries) != sorted([home, *(home + address for address in pages)]):
    problems.append("sitemap.xml and the pages differ")

page_of = {(address.split("/")[0], page.app_id): address for address, page in pages.items() if page.app_id is not None}
if {key[1] for key in page_of if key[0] == "food"} != set(food_names):
    problems.append("the foods with a page are not those that should have one")
without_page = {key[1] for key in expected if key[0] == "ingredient"} - {key[1] for key in page_of if key[0] == "ingredient"}
checked = 0
named_without_page = set()
for (kind, number_of_row), address in page_of.items():
    page = pages[address]
    wanted = {(other, unit, method): rest for other, unit, method, *rest in expected.get((kind, number_of_row), [])}
    other_kind = "ingredient" if kind == "food" else "food"
    found = Counter()
    for name, middle, span, unit, count, sources in (row for row in page.rows if row):
        target = name["links"][0] if name["links"] else None
        if target:
            other = pages[target].app_id
        else:
            named_without_page.add(name["text"])
            candidates = [row[0] for row in connection.execute("SELECT substance_id FROM substance WHERE substance_name = ?", [name["text"]]).fetchall()]
            other = candidates[0] if len(candidates) == 1 else None
        notes = [text for text in unit["notes"] if text and text != "Fresh or dry?"]
        key = (other, unit["text"], notes[0] if notes else None)
        found[key] += 1
        if key not in wanted:
            problems.append(f"{address}: {name['text']} {key} is not in the data as a certain amount")
            continue
        value, low, high, records, names = wanted[key]
        ends = [number(text) for text in span["text"].split("–")] if span["text"] else None
        if not agrees(number(middle["text"]), value) or not (agrees(ends[0], low) and agrees(ends[-1], high) if ends else low == high):
            problems.append(f"{address}: {name['text']} shows {middle['text']} ({span['text']}), the data {value} ({low} to {high})")
        pair = (number_of_row, other) if kind == "food" else (other, number_of_row)
        zero = zeros.get((*pair, key[1], key[2]))
        if count["notes"] != ([f"and {zero:,} of zero"] if zero else []):
            problems.append(f"{address}: {name['text']} has {zero} records of zero, the page says {count['notes']}")
        if number(count["text"]) != records:
            problems.append(f"{address}: {name['text']} counts {count['text']} records, the data {records}")
        cited = [page.sources.get(link.partition("#")[2]) for link in sources["links"]]
        rest = number(sources["text"].split(" and ")[1].split(" ")[0]) if " and " in sources["text"] else 0
        if not cited or not all(text and any(text.startswith(name) for name in names) for text in cited) or len(cited) + rest != len(names):
            problems.append(f"{address}: the sources of {name['text']} are not those of the data: {cited[:2]}")
        checked += 1
    if set(found) != set(wanted) or max(found.values(), default=1) > 1:
        problems.append(f"{address}: {len(set(wanted) - set(found))} amounts are missing, {sum(found.values()) - len(found)} stand twice")

files = {path.relative_to(DIST).as_posix() for path in DIST.rglob("*") if path.is_file()}
for address, page in pages.items():
    if page.base != "../" * address.count("/") or page.canonical != home + address:
        problems.append(f"{address}: wrong base or canonical address")
    if "undefined" in page.text or "null" in page.text or "NaN" in page.text:
        problems.append(f"{address}: a word that must not stand there")
    for target in set(page.links):
        place, _, fragment = target.removeprefix("./").partition("#")
        if target.startswith(("http://", "https://")):
            continue
        if fragment.startswith("/"):
            continue  # an address of the app; its number is compared above
        file = unquote(place) + ("index.html" if not place or place.endswith("/") else "")
        if file not in files or fragment and (place != address or fragment not in page.ids):
            problems.append(f"{address}: {target} leads nowhere")
for what in ("title", "description"):
    for text, count in Counter(getattr(page, what) for page in pages.values()).items():
        if count > 1 or not text:
            problems.append(f"{count} pages have the {what} {text!r}")
for list_page in ("food/", "ingredient/"):
    if {link for link in pages[list_page].links if link.startswith(list_page) and link != list_page} != {address for address in pages if address.startswith(list_page) and address != list_page}:
        problems.append(f"{list_page} does not list every page")
    if f"./{list_page}" not in site.links:
        problems.append(f"the app has no link to {list_page}")

print(f"{len(pages)} pages, {checked} amounts compared (each stands on a food and on a substance page), {len(files)} files in the site, {sum((DIST / name).stat().st_size for name in files) / 1e6:.0f} MB")
print(f"{len(held_back)} foods held back")
print(f"values that are no ingredient and have no page: {sorted(named_without_page)}; substances with an amount and no page: {len(without_page)}")
print("\n".join(problems[:40]))
print(f"{len(problems)} problems" if problems else "No problems.")
sys.exit(bool(problems))
