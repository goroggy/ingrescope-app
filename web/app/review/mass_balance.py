"""Finds the sources whose amounts cannot all be true, and writes them to src/model/massBalance.json for the app and the text pages.

    python review/mass_balance.py            # writes the file
    python review/mass_balance.py --check    # fails if the file does not fit the data

Water, protein, fat, carbohydrate and ash of one source cannot weigh more than the food itself. Dr. Duke's database gives amounts of fresh and
of dried plants without saying which, so where its main components do not add up, none of its amounts for that plant part can be trusted.
In the food composition tables only the main components themselves are in question.

This is a rule for display: the data files stay as they were published. Once a data version is corrected, the lists become empty by themselves.
"""

import argparse
import json
import sys
from pathlib import Path

import duckdb

APP = Path(__file__).resolve().parents[1]
DATA = APP / "public" / "data"
OUTPUT = APP / "src" / "model" / "massBalance.json"

MAIN_COMPONENTS = ("water", "proteins", "fat", "carbohydrate", "ash")
# 100 g of food hold 100 g; 3 g are left for rounding and for components measured on different samples.
MOST_GRAMS = 103
# Without water, the other components of a fresh food stay far below this. Here they make up the whole weight: the material was dry.
LEAST_GRAMS_OF_DRY_MATTER = 97
DUKE = "Dr. Duke''s Phytochemical Database%"


def connect():
    connection = duckdb.connect()
    for name in ("occurrence", "substance", "source_reference"):
        connection.execute(f"CREATE VIEW {name} AS SELECT * FROM read_parquet('{(DATA / name).as_posix()}.parquet')")
    connection.execute(f"""CREATE TABLE amount AS
        SELECT food_id, substance_id, reference_id, quantity_unit, is_dryness_unknown, reference LIKE '{DUKE}' AS is_duke, lower(substance_name) AS component,
               component IN {MAIN_COMPONENTS} AND quantity_unit = 'mg/100 g' AS is_main, coalesce(quantity_value, (quantity_low + quantity_high) / 2) AS amount
        FROM occurrence JOIN substance USING (substance_id) JOIN source_reference USING (reference_id)
        WHERE status = 'quantified' AND doubt IS NULL AND amount IS NOT NULL""")
    connection.execute("""CREATE TABLE balance AS
        SELECT food_id, reference_id, is_duke, sum(grams) AS grams, count(*) AS components, bool_or(component = 'water') AS has_water
        FROM (SELECT food_id, reference_id, is_duke, component, median(amount) / 1000 AS grams FROM amount WHERE is_main GROUP BY ALL) GROUP BY ALL""")
    connection.execute(f"""CREATE TABLE hidden AS
        SELECT food_id, reference_id, is_duke FROM balance
        WHERE grams > {MOST_GRAMS} OR (is_duke AND NOT has_water AND grams >= {LEAST_GRAMS_OF_DRY_MATTER})""")
    return connection


def result(connection):
    pairs = lambda is_duke: [list(row) for row in connection.execute(
        "SELECT food_id, reference_id FROM hidden WHERE is_duke = ? ORDER BY ALL", [is_duke]).fetchall()]
    # Single amounts of Dr. Duke's database carry no note in the data, though their basis is just as unknown, unless the components prove it.
    unstated = connection.execute(f"""SELECT DISTINCT food_id, reference_id FROM amount ANTI JOIN hidden USING (food_id, reference_id)
        WHERE is_duke AND amount > 0 AND NOT is_dryness_unknown
          AND (food_id, reference_id) NOT IN (SELECT (food_id, reference_id) FROM balance WHERE components = {len(MAIN_COMPONENTS)} AND grams >= {LEAST_GRAMS_OF_DRY_MATTER})
        ORDER BY ALL""").fetchall()
    connection.execute("""CREATE TABLE hidden_amount AS SELECT amount.* FROM amount JOIN hidden USING (food_id, reference_id)
        WHERE (amount.is_duke OR is_main) AND amount > 0""")
    # Foods with a shown amount, before and after: the counts in the table substance are those before.
    counts = connection.execute("""
        WITH above_zero AS (SELECT food_id, substance_id, coalesce(quantity_value, quantity_high) > 0 AND doubt IS NULL AS is_shown, reference_id,
                                   lower(substance_name) AS component, quantity_unit FROM occurrence JOIN substance USING (substance_id)),
             before AS (SELECT DISTINCT food_id, substance_id FROM above_zero WHERE is_shown),
             after AS (SELECT DISTINCT food_id, substance_id FROM above_zero WHERE is_shown
                       AND (food_id, substance_id, reference_id, quantity_unit) NOT IN (SELECT (food_id, substance_id, reference_id, quantity_unit) FROM hidden_amount))
        SELECT substance_id, count(*) AS lost, any_value(food_count), any_value(unmeasured_food_count)
        FROM (FROM before EXCEPT FROM after) JOIN substance USING (substance_id) GROUP BY substance_id ORDER BY substance_id""").fetchall()
    return {
        "mostGrams": MOST_GRAMS,
        "hiddenAmounts": connection.execute("SELECT count(*) FROM hidden_amount").fetchone()[0],
        "mainComponents": sorted(row[0] for row in connection.execute(
            f"SELECT substance_id FROM substance WHERE lower(substance_name) IN {MAIN_COMPONENTS}").fetchall()),
        "allAmountsOf": pairs(True),
        "mainComponentsOf": pairs(False),
        "basisUnstated": [list(row) for row in unstated],
        "foodCounts": [[substance, measured - lost, unmeasured + lost] for substance, lost, measured, unmeasured in counts],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true")
    is_check = parser.parse_args().check
    found = result(connect())
    print({key: len(value) if isinstance(value, list) else value for key, value in found.items()})
    if not is_check:
        OUTPUT.write_text(json.dumps(found, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    elif json.loads(OUTPUT.read_text(encoding="utf-8")) != found:
        sys.exit(f"{OUTPUT.name} does not fit the data: run python review/mass_balance.py")


if __name__ == "__main__":
    main()
