# Data dictionary and known limits

Describes the data files of the IngreScope web app, one Apache Parquet file per table. Figures are from the export of
2027-01-01. `FILES.md`, shipped with the data, lists every column with its type.

`substance_id`, `food_id`, `supplement_id`, `label_id` and `allergen_id` join the tables. They may change
between versions. An empty value means "not known" or "not given by the source", never "none".

## Tables

### substance (71,381)
One row per substance.

| Column | Meaning |
|---|---|
| `substance_name`, `substance_kind` | preferred name; compound, mixture or nutrient |
| `pubchem_cid`, `unii`, `inci_name`, `iupac_name` | identifiers and names in other systems |
| `chem_kingdom`, `chem_superclass`, `chem_class`, `chem_subclass` | chemical family; 53,147 substances have a superclass |
| `common_name` | other common English names (834 substances), from Wikidata, separated by semicolons |
| `wikipedia_article` | title of the English Wikipedia article about it (3,368 substances); see `wikipedia_text` |
| `picture_food_id`, `picture_plant_file` | the food or the `plant_picture` whose picture shows what the substance comes from (14 rows, such as essential oils) |
| `is_allergen` | linked to an allergen named by EU law |
| `food_count` | foods with a recorded amount above zero that is not marked as doubtful |
| `unmeasured_food_count` | further foods where it is only estimated, reported without an amount or given with a doubtful amount |
| `supplement_product_count`, `cosmetic_count` | supplement products and cosmetic ingredients (only those that are the substance itself) linked to it |

`synonym` (48,657) holds other names, for search. Some are catalogue codes of chemical suppliers. `substance_function`
(1,559) holds functional roles, from MeSH and PubChem.

### separate_record (16)
Substances that also have a record of their own as the total or as one part of the same nutrient, such as Vitamin E and
alpha-Tocopherol. `substance_id` and `other_id` both point to `substance`; `is_other_total` is true if the other one is the total. Each
pair is given in both directions.

### food (992)
Name, food group, scientific name and lineage of each food, its page at FooDB, and the title of its English Wikipedia article
(879 foods; see `wikipedia_text`).

### food_picture (992)
The credit of each food's picture; the files are in `food-pictures/`. `depicts` says whether it shows the food or the plant or
animal it comes from. 527 are old illustrations from Wikimedia Commons, 465 are new drawings made for IngreScope, without a
source page. Licences: see "Pictures" in `ATTRIBUTION.md`.

### plant_picture (1,576)
The credit of each picture in `plant-pictures/`: plants that occur in cosmetics and are no food in this database. 1,497 are old
plates and other pictures from Wikimedia Commons, 79 are new drawings made for IngreScope, without a source page.
`subject` is the plant shown, `subject_note` is a remark on the name or the form shown.

### protein_picture (70)
The credit of each picture in `protein-pictures/`: experimental 3D structures of enzymes and other proteins from the RCSB
Protein Data Bank. `subject` names the protein and the organism, `method` how the structure was determined, `title` the
paper. `is_example` is true if the picture shows one example of the named group of proteins. `protein_pdb_id` in
`substance`, `supplement` and `cosmetic` points to `pdb_id` here.

### occurrence (5,326,238, all from FooDB)
A substance recorded in a food.

| Column | Meaning |
|---|---|
| `substance_id`, `food_id` | the pair; one pair can have several records. Their number is no weight of evidence, see "Repeated records" |
| `quantity_value`, `quantity_unit` | amount, if the source gives one number; see "Quantities" |
| `quantity_low`, `quantity_high` | lowest and highest amount, if the source gives a range; `quantity_value` is then empty. The low end can be zero |
| `analysis_method` | how Phenol-Explorer's amounts were measured: by chromatography, or by chromatography after hydrolysis, which breaks the compounds down first. The two cannot be compared; empty for other sources, except for three corrected records, where it says that the amount is from the article and not from FooDB |
| `is_dryness_unknown` | true for the amounts of Dr. Duke's database of which we could not tell whether they are for fresh or dry matter; see "Quantities" |
| `is_unit_doubtful` | the unit is probably wrong in the source; no record in this export is marked so |
| `is_absent` | the substance is recorded as zero in this food; see "Recorded as zero" |
| `doubt` | why the amount is doubtful, see "Doubtful amounts"; empty = no known doubt |
| `reference_id` | where the record comes from, see `source_reference` |
| `status` | evidence: `quantified`, `detected`, `estimated` or `unspecified`; see "Evidence status" |

### source_reference (17,325)
Where the recorded values come from. `occurrence.reference_id` points here; it is empty only for FooDB's predictions.

| Column | Meaning |
|---|---|
| `kind` | `publication`, `database`, `website` or `none` (FooDB itself, which names no original source) |
| `reference` | citation or database entry |
| `url`, `doi_url` | link to the source |

Of the 499,228 amounts above zero, 480,558 come from a database (USDA 401,294, DTU 59,709, Dr. Duke's 15,586,
Phenol-Explorer 3,969), 11,306 from a publication, 118 from a website, and 7,246 from FooDB itself, see "FooDB's own numbers". Where USDA no
longer lists an entry (40,853 amounts), the link leads to USDA's archive page; 2,646 amounts without an entry number link to
the start page of FoodData Central.

### doubt (79)
The `reason` behind each value of `occurrence.doubt`.

### supplement (70,164), supplement_label (214,764), supplement_dose (2,019,402)
Ingredient names as printed on supplement labels, the labels, and which label carries which ingredient in what dose.

| Column of `supplement` | Meaning |
|---|---|
| `label_name` | ingredient name as printed |
| `category`, `ingredient_group` | DSLD's own grouping |
| `product_count` | number of products with this name |
| `typical_dose_min`, `_median`, `_max`, `dose_unit` | doses printed on labels; not a recommendation |
| `substance_id` | the substance behind the name, or empty; see "Supplement names" |
| `species` | species, for plants and bacteria |
| `picture_file` | botanical plate of the species, a path under `substance-pictures/`; one name has it |
| `picture_page_url`, `picture_creator`, `picture_license` | source page, creator and licence of the plate |

### supplement_source (40,859)
The plant or material that a label name stands for, for 39,545 of the names in `supplement`, joined by `supplement_id`; `position` is the order.
`source_name` is its common name or, without one, its Latin name, and `organism` its Latin name. The other columns are as in `cosmetic_source`. DSLD does not
state these sources: they were read from the label names by a word list and Latin names. A name for a mixture or a salt can have the
source of only one part of it, and a few links are wrong.

### cosmetic (32,876), cosmetic_annex (2,694) and cosmetic_regulation (3,393)
INCI names with their functions, the annex entries of the EU Cosmetics Regulation that apply to each ingredient, and the entries by substance. The CosIng snapshot is from
2026-05-22; later amendments are missing. Only the legislation itself has legal value.

| Column | Meaning |
|---|---|
| `status` | the annexes that CosIng itself gives for the ingredient. "No annex given in CosIng" does not mean that its use is free of conditions. Where CosIng gives an entry only at another ingredient that is the very same substance, the entry is taken over and marked as such |
| `substance_id` | linked substance, found through the CAS numbers of the CosIng entry or, for about 390 ingredients, through the same name. `status` does not come through this link |
| `is_same_substance` | true if that substance is the ingredient itself (1,308); false if it is only a related substance or a group entry of an EU annex (973), such as 4-hydroxybenzoic acid for METHYLPARABEN; empty without a link. Leave out the false ones when you ask which cosmetics contain a substance, as `substance.cosmetic_count` does |
| `formula_cid` | PubChem compound of the ingredient (4,675 rows), given only where PubChem finds the same single compound for the INCI name and for a CAS number of the ingredient |
| `picture_plant_file` | the file in `plant_picture` that shows the plant in the INCI name (4,753 rows) |
| `is_allergen` | linked to one of the 81 fragrance allergens in `allergen` (404 rows); `allergen_basis` says how. It is a pointer, not a statement that the labelling duty applies: that is decided by the text of Annex III of the Regulation |
| `allergen_basis` | on what the mark rests; the strongest reason is given, and the field is empty without a mark. `annex_entry` (147): CosIng lists the ingredient under an Annex III entry that has to be indicated in the list of ingredients. `label_name` (21): its INCI name is the name of such an entry or one of the names that the entry gives, but CosIng does not link the two. `shared_cas` (236): only its linked substance is such an allergen, because they share a CAS number; this may be a mixture that contains it or another part of the same plant. `cosmetic_annex` holds only what CosIng itself links, so a missing entry there does not mean that there is no duty |
| `cosing_id` | number of the ingredient's page in CosIng |
| `cas_rn` | CAS numbers as CosIng gives them (14,759 rows). Only in the web app's file |
| `organism`, `family` | Latin name of the plant or other organism (9,759 rows) and its family, from Wikidata; filled only if exactly one Wikidata item has the name at the beginning of the INCI name |
| `organism_synonym` | the Latin name in use, where CosIng has an old one or another spelling (991 rows); accepted only if Wikipedia and the GBIF backbone agree, or if only the spelling differs |
| `english_name` | common English name (5,921 rows), from Wikidata or CosIng; empty if the sources do not support one name well enough |
| `wikipedia_article` | title of the English Wikipedia article about the organism or compound (10,283 rows); see `wikipedia_text` |
| `picture_food_id` | the food whose picture shows the organism in the INCI name (2,097 rows) |
| `restriction_note` | what CosIng asks to consider or notes about the ingredient beyond its annex entries (457 rows) |
| `max_concentration` | limit. For colorants (Annex IV) CosIng often gives the permitted product type here, such as "Rinse-off products" |
| `conditions_of_use`, `warning_label` | conditions and label wording, as in CosIng, without HTML tags |

`cosmetic_annex` has one row for each annex entry of an ingredient, joined by `cosmetic_ingredient_id`; `position` is the order.
`origin` says where the entry comes from: `ingredient_field` (the ingredient's own page in CosIng), `entry_list` (CosIng's list of the
annex entries) or `same_substance` (CosIng does not link it; taken over from the very same substance).
2,482 rows are from the ingredient's own page, 134 from the list and 78 from the very same substance.
`relation` is `listed`, `conditional` if the entry applies only under a condition, such as use in hair dyes, or `to_consider` if CosIng only asks
to consider whether the entry applies. `condition_text` is CosIng's remark. `entry_note` is a remark by IngreScope, where CosIng itself seems to be
wrong: SODIUM IODATE has the entry of a UV filter there. The other columns describe the entry.

### cosmetic_source (19,790)
What a cosmetic ingredient is made from or with, one row for each source, joined by `cosmetic_ingredient_id`; `position` is the order. `kind` is
`source` for a natural source (12,903 rows of 6,128 ingredients: soybean for POTASSIUM SOYATE, *Lactobacillus* for a ferment) and
`base` for the kind of material if it is synthetic or modified (6,887 rows of 6,015 ingredients: Polyethylene glycol, Peptide,
Copolymer). `cosmetic.made_from` lists the names of the kind `source`. `organism`, `wikipedia_article`, `picture_food_id` and
`picture_plant_file` are as in `cosmetic`.

CosIng does not state these sources. They were read by IngreScope from the INCI names and CosIng's definitions, with a word list and Latin names.
An ingredient that is fermented or derived from a source by chemistry has it too, and a manufacturer may use another source. Where the name
gives only the genus with certainty, the source is the genus. An ingredient without a row has no known source; it is not thereby synthetic.

### cosmetic_opinion (620) and cosmetic_opinion_ingredient (1,183)
Opinions of the EU's scientific committees on cosmetic ingredients, as links: the SCCS and its predecessors SCCP and SCCNFP,
snapshot of 2026-12-25. No text and no conclusion of an opinion is stored. Left out are 138 documents without a linked
ingredient: guidance, methods, topics, and substances that CosIng does not have as an ingredient.

| Column of `cosmetic_opinion` | Meaning |
|---|---|
| `opinion_id` | key, joins the two tables |
| `committee`, `opinion_number` | whose list has it, and its number, such as `SCCS/1656/23`; some, mostly the oldest, have none |
| `title` | the subject in the words of the committee's list, typing errors included |
| `document_type` | `opinion`, `advice`, `addendum`, `clarification`, `guidance` or `statement` |
| `opinion_status` | `final`, or `preliminary` for a draft |
| `comments_until` | end of the consultation on a draft; compare it with today |
| `adopted_on`, `final_version_on` | last day of the meeting (empty if not known exactly), date of a later version that the link leads to |
| `opinion_url`, `snapshot_date` | page of the opinion or the document itself, date of the snapshot |

`cosmetic_opinion_ingredient` links the opinions to 725 ingredients through `cosmetic_ingredient_id`. `relation` is `subject`
if the opinion is about the ingredient itself, and `group` if it is about a group, a list, a topic or a close relative and
its document names the ingredient.

When you use an opinion: say that it exists and link to it, never what it found or whether the ingredient is safe. A later
opinion can replace an earlier one, and the data does not say which. An ingredient without an opinion here may still have
been assessed. The opinions are those of the independent committees, not necessarily the position of the European Commission.

### wikipedia_text (8,463)
The first sentences of English Wikipedia articles, shortened, with the article's address, revision and licence. `title` is
what `wikipedia_article` names in `food`, `substance`, `cosmetic`, `cosmetic_source`, `supplement_source` and `allergen`. An article may be about something more general than the
row that points to it: the plant and not the extract, lysine for L-lysine, zinc for Zn2+, an acid for its salt. The texts are under CC BY-SA 4.0 and were not checked by IngreScope.
This table is part of the web app only, so a downloaded data package does not hold it.

### allergen (95), food_allergen (259), substance_allergen (117)
Allergens named by EU food and cosmetics law, linked to foods and to substances: the 14 of food labelling, and the 81 entries of
Annex III of the Cosmetics Regulation whose presence has to be indicated in the list of ingredients. Where the regulation prescribes one name for
several substances or oils, such as Citral or Rose Ketones, that name is given. A food is linked through its species
(wheat, shrimp, almond), or through its name if the name itself says that it is the allergen or is made of it (cheese, tofu,
rye bread). Milk and eggs are linked to milk and egg products, not to the meat of the animal. Mixed foods that only may
contain an allergen, such as Cake, Sauce or Sausage, were not assessed: no allergen listed does not mean that a food is free of it.
`wikipedia_article`, `pubchem_cid`, `picture_food_id` and `picture_plant_file` describe the allergen where one article, compound or
picture fits it.

### health_claim (2,337), health_claim_substance (878), health_claim_reference (3,016)
The EU register of health claims, snapshot of 2026-12-25: 269 authorised, 2,067 non-authorised and 1 revoked claim, the
substances they are about, and the EFSA opinions and legal acts behind them. `claim_code` joins the three.
`health_claim_reference.title` and `doi_url` are filled for 2,510 of the 2,511 references to EFSA opinions, from Crossref. The title
says which opinion it is; `reference_url` is the register's address, empty for two pages that no longer exist.

| Column of `health_claim` | Meaning |
|---|---|
| `claim_status` | `authorised`, `non_authorised` or `revoked` |
| `legal_basis` | article of Regulation (EC) No 1924/2006: 13(1) general function, 13(5) newer or proprietary evidence, 14(1)(a) reduction of a disease risk, 14(1)(b) children's development and health |
| `subject_text` | the nutrient, substance or food that the claim is about |
| `claim_text` | the claim, a quotation |
| `conditions_of_use`, `restriction_of_use`, `footnote_text` | what a food must meet to bear the claim, further conditions and warnings, the act's footnote. `conditions_of_use` is filled for every authorised claim |
| `wording_source` | `regulation` = quoted from the legal act; `register` = as the register has it. 1,860 non-authorised claims have no legal act with their text |
| `wording_act` | CELEX number of the act that has the wording |
| `non_authorisation_reason` | why the claim was refused; the register gives none for two claims |
| `register_note` | the register's explanation of the revocation |
| `health_relationship` | the effect as EFSA named it |
| `entry_ids` | numbers in the consolidated list of Article 13 claims |
| `protected_for`, `protected_until` | only this applicant may use the claim until this date; compare it with today |
| `register_url`, `snapshot_date` | the claim's page in the register, date of the snapshot |

`health_claim_substance.relation` is `same` if the substance is what the claim names, and `form` if the claim names a vitamin
and the substance is one form of it. 692 claims are linked. The links are reviewed rules, not name matches; claims about foods,
plants, bacteria, combinations and classes of substances have no link.

When you use a claim:

- Quote `claim_text` unchanged, with `conditions_of_use` beside it, and `restriction_of_use` and `footnote_text` if filled.
- Give its status. A refused claim is not a statement of fact.
- A claim is about foods that meet its conditions, not about the substance in any amount.
- A substance without a claim here was not necessarily refused: claims still under assessment, claims on plants that are on
  hold and nutrition claims such as "source of" are not in the register.
- Only the Official Journal of the European Union is authentic.

### off_product (787,117)
Open Food Facts products with a recognised ingredient. `percent_estimate` is Open Food Facts' own estimate. It is given only
for 541,389 rows of 27 bulk ingredients such as water and sugar: for vitamins and other small additions the estimate is too rough. This file is under
the ODbL.

## How links are made, and what they are worth

### Evidence status

| `status` | Records | Meaning |
|---|---|---|
| `quantified` | 709,632 | a recorded amount, not a FooDB prediction; 499,228 are above zero. For 7,386 FooDB names no original source |
| `detected` | 61,057 | a record without an amount. It says that the substance is present only if it has no `doubt`, as 31,632 records do |
| `estimated` | 3,764,695 | predicted by FooDB, not measured |
| `unspecified` | 790,854 | FooDB does not say where the record comes from |

The web app first shows only recorded amounts above zero without a `doubt`. The visitor can switch on the rest.

### Recorded as zero
`is_absent` is true if a recorded amount of the substance in the food is zero, none without a `doubt` is above zero, and no source reports it as
detected. An estimate or a record without a stated basis does not outweigh a recorded zero. A zero
with a `doubt` does not count. All records of the pair are then
marked: 91,708 records of 20,942 food-substance pairs. Leave them out when you ask which foods contain a substance. A
zero may also mean that the amount was below what the method could detect.

Not every recorded amount was measured in that food. The Danish database, for example, sets a zero without analysis where a
food is known not to contain a nutrient, and borrows or estimates some values.

### Doubtful amounts
43,290 of the 499,228 amounts above zero are marked in `occurrence.doubt`. They stay in the data; do not quote them without
checking the source.

| `doubt` | Amounts above zero | Reason |
|---|---|---|
| `group_amount` | 8,784 | the amount belongs to a group of similar fats, and FooDB repeats it for every member of the group; mostly cow's milk |
| `vitamin_a_iu` | 4,879 | vitamin A in international units, which say how much activity a food has by an older conversion |
| `usda_other_edition` | 4,832 | the 2018 edition of the USDA table gives less than half or more than twice this amount for the same entry, or one of the two is zero |
| `usda_ash_unnamed` | 4,082 | the record does not name its nutrient. Many of these ash amounts belong to another entry of the USDA table, often to the cooked or canned food |
| `other_part_entry` | 3,443 | entries of the USDA and Danish databases and Phenol-Explorer on another part of the plant than the food's name means: pumpkin seeds under three squashes, turnip greens under turnip, lemon peel under lemon. Marked in 22 foods |
| `duke_basis_open` | 3,176 | Dr. Duke's database does not say whether the amount is of the fresh or the dried plant. In a plant with much water the two differ several times. Marked where the USDA or the Danish table has the substance in the same food, and for fat, protein, carbohydrate and ash |
| `duke_above_others` | 202 | as above, in foods where no such table has the substance: the amount, or the high end of its range, is more than three times the highest undoubted amount that any other source gives for the same food and substance. Most are trace elements in vegetables. For 163 of them the only other source is FooDB's own numbers, for which it names no source |
| `niacin_equivalent` | 2,507 | niacin equivalents include what the body makes from tryptophan |
| `dtu_other_edition` | 2,153 | Version 6.1 of the Danish table gives another amount for this entry: more than twice as much, less than half, or zero against an amount |
| `duke_other_part` | 2,111 | reported for another part of the plant than the one this food's name means. The source names the part |
| `milk_later_compound` | 1,296 | compounds that FooDB added later to the records of articles on milk, together with plant compounds, drugs and pesticides; the numbers repeat between unrelated compounds |
| `folate_equivalent` | 1,110 | dietary folate equivalents count added folic acid 1.7 times |
| `beer_wine_unit` | 755 | beer and wine values that FooDB holds twice, once as mg/100 g and once as mg/L |
| `oil_entry` | 587 | an oil that FooDB files under the plant or the animal and that has no food of its own, such as almond oil under almond |
| `other_food_entry` | 454 | the entry of the source describes another food or another species |
| `unclear_food` | 268 | Red tea is black tea in China and rooibos, another plant, elsewhere. FooDB does not say which one it means, and its data are those of tea in general |
| `duke_no_part` | 251 | the source does not say which part of the plant it means, and this food is only one part of it |
| `unnamed_form` | 233 | the record does not say which form of the vitamin it gives |
| `article_unit` | 170 | the unit of a whole article cannot be right: some of its amounts are far more than the food can hold |
| `duke_essential_oil` | 217 | reported for the essential oil of the plant, not for the food. The food holds far less |
| `foodb_own_metal` | 214 | FooDB's own numbers for metals, without a source; they differ up to a hundred thousand times from food composition tables |
| `usda_cla_corrected` | 176 | USDA corrected this amount later: the 2018 edition of its table gives far less conjugated linoleic acid for this beef |
| `duke_other_edition` | 134 | Dr. Duke's database, as it can be downloaded today, does not have this amount for this plant, part and compound |
| `phenol_other_edition` | 131 | Phenol-Explorer, as it can be downloaded today, does not have this amount for this food and compound, or gives one more than twice apart |
| `sum_above_food` | 117 | water, protein, fat, carbohydrate and ash of one entry of the source, as far as it gives them, add up to more than 103 g in 100 g of food. At least one of them is wrong, and it cannot be told which; 26 entries, 11 of them Dr. Duke's |
| `isomer_amount` | 66 | the article gives one number for compounds with the same formula, or does not tell them apart. FooDB repeats it for each of them |
| `far_above_tables` | 39 | more than ten times the highest amounts that food composition tables give for foods of this group |
| `milk_isoflavone_unit` | 27 | hundreds of times more than other sources find in milk; the unit is probably nM, not uM |
| `own_animal_compound` | 43 | FooDB gives this number without a source. Creatinine and carnosine belong to muscle; plants hold only traces |
| `own_unnamed_drink` | 39 | FooDB names no source for this number, and several of its numbers for beer and wine without a source are far above those of other sources |
| `milk_vitamin_unit` | 36 | hundreds of times more than other sources find in milk; the unit is probably nM, not uM |
| `duke_seed_oil` | 35 | reported for the oil pressed from the plant or its seed, not for the food |
| `duke_hot_pepper` | 24 | pungent compounds of hot peppers recorded for sweet peppers |
| `usda_vitamin_e_added` | 20 | the source gives here only the vitamin E that was added to the food, not all the vitamin E in it |
| `colostrum` | 6 | measured in the milk of the days around birth |
| `duke_far_too_much` | 12 | Dr. Duke's amounts of vitamin K in blueberry, blackcurrant and lentils, biotin in wheat, pulses and garlic, and dehydroascorbic acid in bell pepper: dozens to hundreds of times more than food composition databases find |
| `enriched_food` | 6 | from an article on foods with added vitamins |
| `own_amino_acid` | 187 | FooDB's own amino acid amounts in 20 foods where they weigh more than all the protein of the food, probably because they are for dry matter. Not marked: amounts between half and twice the middle of the USDA and Danish tables, or equal to one of their numbers |
| `article_two_units` | 60 | volatile compounds in milk (Gaspardo 2009): the table gives mg in 100 g of dry matter, the text µg for the same numbers |
| `own_two_versions` | 57 | FooDB holds this measurement of its own twice, with different numbers, and does not say which one is right. Mostly rye, where one set is 2.4 times the other |
| `own_row_slipped` | 23 | yellow zucchini: a slipped row in FooDB's own numbers, each number is that of another compound |
| `own_contradiction` | 44 | FooDB's own numbers for the same substance and food differ more than ten times from each other |
| `own_off_tables` | 27 | FooDB's own number is more than ten times above or below what other sources give for this food |
| `milk_far_too_little` | 6 | hundreds to thousands of times less than other sources find in milk; the unit is probably wrong |
| `own_glutamine` | 9 | more glutamine or asparagine than food tables give for it and its acid together |
| `not_in_article` | 3 | the summary of the article does not name this compound among those it measured |
| `own_far_too_much` | 36 | FooDB gives this number without a source. It is from thirty to a thousand times above its numbers for other foods |
| `base_total` | 10 | the article gives one number for the purines and pyrimidines together. FooDB repeats it for each of them |
| `milk_far_too_much` | 23 | far more than milk holds of this compound |
| `other_compound` | 20 | the number probably belongs to another compound that the article measured. FooDB linked it to this one by mistake: pesticides and drugs in milk stand under the names of plant compounds |
| `sum_of_isomers` | 82 | milk: the source measured all phosphatidylcholines with the same number of carbon atoms and double bonds together. FooDB filed the sum under one of them, with two named fatty acids. In 20 of them (Foroutan 2019) FooDB did not keep the source's own name, so there this is a conclusion from the same compounds in the other study |
| `sphingomyelin_backbone` | 38 | milk: the article gives the sphingomyelin without its backbone. FooDB chose the d18:0 form, but milk holds mostly d18:1 |
| `other_lipid_class` | 4 | milk: the article measured a phosphatidylcholine whose two fatty acids have 24 carbon atoms together. FooDB linked it to a lysophosphatidylcholine, which has only one fatty acid |
| `source_name_unclear` | 3 | the name in the source does not say for certain which compound was measured |
| `share_of_fat` | 2 | fatty acids of anise that together weigh more than all its fat; the number is probably a share of the fat, not of the food |
| `milk_vitamin_b6_unit` | 4 | more than 300 mg of vitamin B6 in a litre of milk; the unit is probably nM, not uM |
| `duke_other_fatty_acid` | 1 | alpha-linolenic acid in coffee beans, 3.3 to 7.2 g in 100 g: implausible against the 7.4 to 17 g of fat in the same entry, and probably another fatty acid |
| `duke_furfural_yield` | 3 | grams of furfural in 100 g of a seed. It forms when plant fibre is boiled with acid; this is most likely the yield of such a treatment |
| `table_slip` | 3 | far more than the same table gives for similar foods, probably a slip in the table |
| `dtu_kidney_alanine` | 2 | more alanine than all the protein of the same entry |
| `duke_plant_cholesterol` | 2 | implausible for the food |
| `milk_pectin` | 1 | implausible for the food |
| `dtu_pikeperch_lactose` | 1 | implausible for the food |
| `dtu_wine_cholesterol` | 1 | implausible for the food |
| `plant_vitamin_b12` | 1 | vitamin B12 in peas, which hold none |
| `article_row_slipped` | 1 | lactitol in milk (Klein 2010): a slipped row of the article's table, the numbers are those of phosphocreatinine |
| `usda_outside_range` | 1 | glycitein in soy milk: the amount is outside the range that the same record gives |

Zeros can have a `doubt` too, 57,314 in all. Such a zero does not say that the food is free of the substance. Most are of
`dtu_other_edition` (4,548), `usda_vitamin_e_added` (3,567), `usda_other_edition` (2,099), `vitamin_a_iu` (1,963), `oil_entry` (1,880) and these:

| `doubt` | Zeros | Reason |
|---|---|---|
| `dtu_zero_unconfirmed` | 38,919 | Zero in FooDB, but version 6.1 of the Danish table does not confirm it: this entry or this nutrient has no value there. The zero probably means that nothing was filled in |
| `zero_beside_amount` | 691 | Zero, but another record of the same entry of the source gives an amount |
| `dtu_fibre_unfilled` | 498 | a second fibre column of the Danish table (AOAC) that is zero for every food in FooDB: it was not filled in |
| `zero_only_article` | 464 | every amount that FooDB has from the article is 0, so its numbers were probably lost: 13 publications, such as one on the main phenolics of broccoli |
| `zero_without_unit` | 254 | FooDB holds the 0 without a unit twice, here as 0 mg/100 g, all in beer and wine |
| `zero_one_end` | 69 | the source gave only one end of a range here, and FooDB wrote zero |
| `zero_for_trace` | 8 | the article says trace, and FooDB wrote 0: four aroma compounds in red wine |

Records without an amount (`detected`) can have one as well, 29,425 of the 61,057. The source does not show that the substance is in this food:

| `doubt` | Records without an amount | Reason |
|---|---|---|
| `dfc_food_group` | 8,285 | the source names only a group of foods, and FooDB copied the record to single foods: onions, two mushrooms, breakfast cereal, tea, coffee and potato. The group "Tea" includes herbal teas such as ginseng |
| `duke_other_part` | 5,502 | see above |
| `no_published_source` | 5,495 | FooDB names no source, and gives no amount. 5,278 of them are 203 substances that FooDB repeats under 26 foods, most of them cereals |
| `knapsack_no_part` | 4,329 | the KNApSAcK database links substances to species and never names a part of the plant; marked where the food is only one part of it |
| `duke_essential_oil` | 2,582 | see above |
| `duke_no_part` | 1,698 | see above |
| `unclear_food` | 553 | see above |
| `duke_seed_oil` | 413 | see above |
| `zero_without_unit` | 257 | FooDB has the number 0 without a unit, all in beer and wine |
| `empty_cell` | 259 | the source gives amounts, and FooDB took over its empty cells: the Danish table, thirteen articles and an unpublished study of milk. An empty cell can mean not detected, not measured, or found but not measured |
| `vitamin_a_activity` | 41 | the source gives vitamin A activity, which in plants comes from carotene, and FooDB filed it under retinol |
| `vitamin_d_form` | 7 | the source gives vitamin D without its form, or vitamin D3, and FooDB filed it under vitamin D2 |
| `vitamin_not_in_plants` | 4 | vitamin B12 or D in lettuce, mung bean and gram, named without an amount. Plants hold no vitamin B12 and next to no vitamin D |

A substance found in the root of a plant is not thereby found in its fruit. Leave these records out when you ask which foods contain
a substance. For `is_absent` they do not count as a find.

An amount without a mark is not proven right: only these cases were looked for.

### Repeated records
FooDB holds many records twice or more: the same substance, food, amount and source under several entries. In the working
database 142,484 of the 916,827 records that were compared repeat another one, and they are left out here. About 1,750 records still look like
an exact copy in this file. They differ in what the file does not hold: the name, the part or the preparation of the food in the source, or its
citation there; nearly all are from articles. 337 records of the USDA and the Danish table that have no name of the food
are left out as well, because the same table gives the same amount for this food under a name. FooDB also loaded its own amino acid measurements twice, the second time mostly rounded; 257 such copies are among the repeats. Repeats that differ in the citation can remain too, and one measurement can reach FooDB through several databases. Do not use the number of
records as a measure of how sure a finding is.

### Quantities
An amount above zero is a `quantity_value` above zero or a range whose `quantity_high` is above zero. If you filter on
`quantity_value` alone, you lose the ranges.

Where a source gives a lowest and a highest amount, FooDB stored only the middle of the two, a number that nobody
measured. It is not given here: the record has the two ends instead. This concerns Dr. Duke's database, part of the USDA's entries
and some articles. An article's mean with its standard deviation is not a range, and stays one number.

- Dr. Duke's database does not say whether an amount is for fresh or dry matter. Many of its ranges are one amount given for both: the high end is
  the low one divided by the share of dry matter in the same plant. `quantity_value` has the low end, the fresh one, where the water of the plant
  shows this and at least three other compounds have the same ratio (not required in plants whose highest recorded water is below 15%), or, without an amount of water, where five others have it and protein,
  carbohydrate, nitrogen or an amino acid is among them (3,328 records of the working database). In such foods
  with at least 50% water it agrees with the USDA and the Danish table (median of the ratio 1.00). Ranges in plants with less than 15% water, and the water
  itself, stay ranges (1,659). For the other 6,667 ranges and 3,210 single amounts it cannot be told: they have `is_dryness_unknown`, and where a food
  composition table has the substance too, the `doubt` `duke_basis_open`; where it, or the high end of its range, is more than three times the highest amount of every other source, `duke_above_others`.
  An amount that has only the first mark can be several times too high for the fresh food.
- A Dr. Duke amount whose basis is known can also be far above the other sources (about 130 are more than three times higher, as read for version 1.0.4). These have no `doubt`:
  the other source is mostly another part or form of the food, such as lotus root against lotus seed, or brewed tea against tea leaves.
- Within one entry of a source, water, protein, fat, carbohydrate and ash without a `doubt` never add up to more than 103 g in 100 g. Across the entries of a food they can, in 27
  foods: raw, cooked and dried samples stand under one food, such as fresh and dried basil.
- In the working database 16,663 records had such a middle: 11,654 of Dr. Duke's, 4,109 of the USDA (185 of them with both ends equal, given as one amount) and 900 of articles.
- For 13 milk records from two articles (Klein 2010 and Klein 2012 in `source_reference`), the lower end is missing in FooDB. The 0 in `quantity_low` was not
  measured there. They are not marked.
- Article ranges are given as FooDB stores them, except the corrected records listed here. For some articles the two ends are the means of groups, not
  the lowest and highest measured values. We compared 20 of the 51 articles with their source; the other 31 were not checked.
- Corrected from the articles, all in cow's milk: cadmium (Jeng 1994, one record, 0.000187 to 0.00154 uM; FooDB has ten times as much) and beta-carotene
  (Chotyakul 2014, one record, 0.0745 to 1.58 uM; FooDB has 10.293 as the upper end, from the row of retinol).
- Corrected from the article, in red wine: ethyl octanoate (Frontenac, PubMed 26083035, one record, 1.128 mg/L; FooDB has 0.001, because it read "1 128" µg/L as 1).
- The USDA's own average stands elsewhere in its files, and it is not always the middle of the range.
- Vitamin A of the USDA and the Danish database is in µg RAE/100 g (retinol activity equivalents), or in international units (IU)
  where the source gives only those.
- Phenol-Explorer gives drinks in mg per 100 ml, everything else in mg per 100 g.

FooDB's values contain unit errors. In the working database 34,577 were converted by documented rules, and 593 were withheld
because the right unit cannot be told, the value is impossible or it is not an amount in the food. Errors that no rule covers may remain.

### FooDB's own numbers
For 7,246 amounts above zero FooDB names no source: its field for the citation says only `MANUAL`. Here the source is given as FooDB. They are for 34 plant foods, beer, grape wine and four
kinds of cow's milk; those of milk are from an unpublished study of the FooDB group (Saleem et al., in preparation 2015). Nobody can look them up in a publication. We compared them
with the other sources and with each other: 3,944 stay without a mark, and the rest have a `doubt`. No mark means only that the size is believable.

### Substance of a food record
FooDB files some records under the wrong substance, for example phosphorus under (R)-oxypeucedanin. 288,723 records were
moved to the right one by 509 documented rules. 243 of these rules join a substance that FooDB has twice, most of them under two spellings of its name. For records without a name, the evidence is that the same foods carry the same
values under the right name in FooDB's other rows.

### Food of a record
FooDB files some records under the wrong food, for example gin under eggplant and oyster under oyster mushroom. 20,639 records
were moved to the right one by 348 documented rules, based on the food name that the source itself gives. Many of them are oils that FooDB
files under the plant or the fish, such as soybean oil under soy bean and cod liver oil under cod. Those that the right
food already had are left out.

### Supplement names
A label name is linked to a substance in one of three ways. The counts are before merging spellings:

| Basis | Names |
|---|---|
| the label is the preferred name of a substance | 829 |
| the label matches a DSLD ingredient whose name is that of a substance | 543 |
| the label matches a DSLD ingredient linked by UNII, PubChem CID or unique name | 738 |

After merging, 2,092 of the 70,164 names (3%) are linked, but they make up 47.6% of all label uses. Plants, bacteria,
enzymes, blends and totals such as "Total Fat" are not single substances and stay unlinked on purpose. So do salts that would
only match their base. The links were checked by reading 140 random and the 100 most used ones. The clearly wrong ones were
removed, by rule or by name. Rarer names were not all read.

## Known defects

- 2,229 substances have no name in FooDB. They and their 220,523 food records are left out.
- 12 of the 992 foods have no records. Eleven more have only doubtful amounts. For Babassu palm, Cupuaçu, Shea tree, Spotted seal and
  Thistle, FooDB's amounts describe the oil; for Tinda they are of another food; for Red tea see below. Alcoholic beverages, Cereals
  and cereal products, Coffee and coffee products, and Fishes are groups with a few amounts of ash that belong to other entries.
- 319 of the 992 foods have no species name. Allergens are given only for those whose name says it, such as Cheese or Tofu.
- CosIng's "other restrictions" field is faulty in the source snapshot: most entries carry the same unrelated sentences.
  It is left out. For the exact conditions of an annex entry, read the regulation.
- FooDB often has the structure of another stereoisomer under a right name. 79 substances were corrected against PubChem
  (retinol, vitamin D3, oleic acid, EPA, squalene and others). Other structures leave the stereochemistry open.
- "Vitamin D" (D2 and D3 together) and "Vitamin B6" (a group of compounds) have no structure of their own, so `pubchem_cid`
  is empty there on purpose.
- Enzymes and other proteins, polymers, plants, extracts and groups of compounds, such as Amylase, Phytosterols and Agar, are not single
  compounds. Where FooDB or PubChem gave one of them the identity of a single compound, it is left out of the data files.
- FooDB often has the structure or the CAS number of another compound beside a name; in parts of its compound table the structures have slipped by some
  rows. The amounts follow the name. So 1,225 structures were removed (919) or replaced by the one that PubChem gives for the name (306).
- For version 1.0.2 every substance with a stored structure was compared with PubChem, ChEBI, LIPID MAPS and its CAS number. Where the published PubChem
  number or IUPAC name was that of another structure, it was replaced if two independent sources agree on the right one (75 substances), and left out
  if they do not (866). An empty `pubchem_cid` or `iupac_name` can therefore mean "not certain". Three faults of FooDB explain most of these:
  its triglycerides are drawn as the mirror image of what the name says (743 of the 866); its CDP-diacylglycerols have a wrong sugar; and records from
  PlantCyc with a charged nitrogen lost hydrogens. The chemical family of these substances is kept, because it is the same for isomers.
- The name, number and family of the 1,958 substances with a visible amount were also read one by one. 187 of them are confirmed only by PubChem's own list of names,
  and for 54 no outside source has the name.
- That comparison has limits. 5,743 substances have no stored structure and could not be compared. For 44,816 others only the formula could be
  checked, against the one computed from the name, so a wrong isomer among them would not have been found. FooDB's stored structures are not published
  here; errors that affect only them were left for a later version.
- 70 substances have no chemical family although the classification gives them one, because it contradicts the compound: 17 sugars that it files under the
  lipids, such as Turanose, Lactitol and Dextran; 51 terpenes with another number of carbon atoms than their class has, such as beta-Bergamotene, which
  has 15 and stood under the monoterpenoids; sulfur; and one anthocyanin. About 480 terpene glycosides and others with many oxygen atoms were not judged.
- Names of groups, such as Phosphatidylcholine, Cardiolipin, Procyanidin and Pectic acid, have no PubChem number and no IUPAC name, because FooDB draws a single
  member of the group. The same holds for names that leave open which form is meant, such as Arabinose (D or L).
- Several substances can share one structure. Most are isomers that FooDB draws without the difference, such as cis- and
  trans-carveol: the structure is right as far as it goes, but it does not tell them apart. A few are the same compound twice.
- Dimethisterone and flunisolide stand twice each. CosIng has the anhydrous form and the hydrate as two substances with two CAS numbers, under one name.
  A name with (±) can have the structure of one of the two forms.
- FooDB does not say which edition of the USDA database it copied. 339,687 of its 380,847 USDA amounts could be compared with
  USDA's own files (SR Legacy, 2018): 91.7% agree within 1%. 453 entries differ in more than half of their amounts, probably
  because FooDB holds an older edition; that is an assumption. Of these, the amounts that differ more than twofold are marked
  `usda_other_edition` and hidden in the app. The other 41,160 amounts have no counterpart in USDA's files.
- FooDB's amounts from the Danish database, Dr. Duke's database and Phenol-Explorer were compared with the present edition of each. Amounts that
  differ more than twofold, or stand against a zero, are marked `dtu_other_edition`, `duke_other_edition` or `phenol_other_edition`. FooDB may have copied an
  older edition, so a mark does not prove an error. Zeros for which the Danish database has no value now are marked
  `dtu_zero_unconfirmed`. The 15,000 or so amounts from articles were not compared one by one with the originals.
- Cadmium, chromium, aluminium and vanadium in cow's milk come from a named article, and another article gives nearly the same amounts, so they are not marked.
  Other articles report far lower ones. Do not quote them as typical of milk.
- In a random sample of 200 measured substances checked against the sources, 13 had an error (6.5%; 95% interval 3.8 to 10.8%).
  The errors found and others of the same kinds were then corrected or marked. A second sample of 200, from version 1.0.1, had 19 (9.5%; 6.2 to
  14.4%), 7 of them visible in the data files. The two rates do not differ significantly. The visible errors of the second sample, and others of
  the same kinds, were corrected or marked for version 1.0.2. A third sample of 200, from version 1.0.2 before its last corrections, had 19 as well (9.5%; 6.2 to
  14.4%), 10 of them visible in the data files (5.0%; 2.7 to 9.0%), two of these a strong suspicion. The visible ones were then corrected or marked.
  A check of this kind does not find every error.
- FooDB's "Red tea" can mean black tea (as in China) or rooibos, another plant, and its data are those of tea in general. All its
  records are marked `unclear_food`.
- FooDB's own predictions (`estimated`) were not checked by IngreScope.
- Some substances taken from the annexes of the EU Cosmetics Regulation have the title of the entry as their name, word for word, with its conditions.
- About 480 cosmetic ingredients have no `substance_id` although a substance here has their CAS number. They are not linked automatically, because a number
  can stand for a group: that of the poloxamers, for example, would lead to another compound. An empty `substance_id` therefore does not mean that the
  substance is missing here.
- `iupac_name` is filled for about 2,600 of the 71,381 substances only. FooDB has such names for many more, but they are computed from its structures, part of
  which are wrong (see above), so they were not taken over. Some names leave the stereochemistry open where the structure shows it.
- 67 ingredients of the CosIng database are missing here; 31 of them are present under another number.
- A few substances can still exist twice under different names. Where the CAS number, the structure or the name proved it, the
  two were merged; isomers, and names that leave the isomer open, were kept apart. Amounts of the whole vitamin are under "Vitamin B12" and "Vitamin B6";
  "Cyanocobalamin" and "Pyridoxine" hold only what the source calls so, and the vitamin B12 that the USDA lists as added.
  Likewise "Vitamin C" is the total (ascorbic and dehydroascorbic acid) of the USDA and the Danish database, and "L-Ascorbic acid" holds only
  the records of that compound. "Carbohydrate, available" is the Danish carbohydrate without fibre.
  Rutin is "Quercetin 3-rutinoside".
- Some of Dr. Duke's records name no part of the plant, or only "plant". They are marked as `duke_no_part`, except for 62 foods that
  are the leaf, the stalk, the flower or the whole plant, such as tea, thyme and chamomile.
- 11,264 `detected` records of the reference `DFC CODES` name a group of foods, not a single food, and are not marked. Most stand
  under a food that is the whole group, such as Fruits or Pulses. Read them as "found in some food of this group". Garden tomato
  and Cocoa bean have such records too.
- 1,297 records of the reference `KNAPSACK` are not marked, because the food is the leaf, the flower or the whole plant, or a
  mushroom, an alga or an animal.
- Oil palm and Oil-seed Camellia are foods in name only: all their amounts describe the oil.
- Dr. Duke's database gives many high amounts of metals and of compounds in dried leaves. They can be true for dry matter and are not marked.
- The articles behind the marks `empty_cell`, `zero_without_unit` and `zero_only_article` were not read, only the abstracts of five of them. Many of these substances may be in the food after all.
- The `detected` records without a mark were not checked one by one against their sources.
- A missing record never means that the substance is not present.
