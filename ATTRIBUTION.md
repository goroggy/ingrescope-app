# Sources, licences and attribution

IngreScope combines data from many sources. This file says what comes from where, under which terms, and
what was left out. The terms were checked on 2026-12-22 and 2026-12-23. This is the maintainers' reading of the
published terms, not legal advice.

## Licences of this project

| Part | Licence | File |
|---|---|---|
| Code of the web app (`web/`) | MIT | `LICENSE` |
| Compiled data tables and the app's data files | CC BY-NC 4.0 | `DATA_LICENSE.md` |
| Open Food Facts files (names starting with `off_`) | ODbL 1.0 | `DATA_LICENSE.md` |
| Wikipedia texts (`wikipedia_text.parquet`, in the web app only) | CC BY-SA 4.0 | `DATA_LICENSE.md` |
| Pictures | the licence given for each picture | `food_picture.parquet`, `plant_picture.parquet`, `protein_picture.parquet`, `supplement.parquet` |

The data is non-commercial because FooDB, the source of all food-compound records, is non-commercial. Anyone who
needs commercial use has to ask FooDB (and ClassyFire) themselves; IngreScope cannot grant it.

## Data sources

"Checked" says how the terms were established: **page** = read on the source's own site; **search** = the site
refused automated access, the statement was read in a search engine's copy of the source's page; **API** = stated by
the source's own API.

| Source | Used for | Terms | Checked |
|---|---|---|---|
| [FooDB](https://foodb.ca) | foods, compounds, food-compound records and quantities | CC BY-NC 4.0; asks users to cite FooDB | search ([compliance page](https://foodb.ca/compliance)) |
| [ClassyFire](http://classyfire.wishartlab.com) | chemical families | free to use; commercial redistribution needs the authors' permission | page |
| [NIH ODS DSLD](https://dsld.od.nih.gov) | supplement labels, ingredients, doses | CC0 1.0, stated in the [API documentation](https://api.ods.od.nih.gov/dsld/v9/). It does not say separately that the bulk CSV download is covered | page |
| [CosIng](https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database_en) | INCI names, functions, annex entries | the [Commission's notice](https://commission.europa.eu/legal-notice_en): CC BY 4.0 for content owned by the EU unless otherwise indicated. No separate licence for CosIng was found, and the CosIng page refers to the Personal Care Products Council for INCI names | page |
| [EU Register of health claims](https://ec.europa.eu/food/food-feed-portal/screen/health-claims/eu-register) | authorised, non-authorised and revoked health claims | the same Commission notice: CC BY 4.0 for content owned by the EU unless otherwise indicated. No separate licence for the register was found | page |
| [Open Food Facts](https://world.openfoodfacts.org) | packaged products and their ingredients | database [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), contents DbCL | page |
| [PubChem](https://pubchem.ncbi.nlm.nih.gov) | compound identifiers, structural formulas | [NCBI](https://www.ncbi.nlm.nih.gov/home/about/policies/) places no restrictions of its own; depositors may hold rights. No single PubChem licence was found | page |
| [MeSH](https://www.nlm.nih.gov/databases/download/terms_and_conditions_mesh.html) | functional roles | free; name NLM as the source, give the version or say that the data may not be current, imply no endorsement | page |
| [NCBI Taxonomy](https://www.ncbi.nlm.nih.gov/taxonomy) | organism names and lineages | as PubChem, above | page |
| [PubMed](https://pubmed.ncbi.nlm.nih.gov) | titles, journals, years and DOIs of the articles behind the amounts in foods; a search link for each substance | NLM claims no copyright on abstracts, but publishers or authors may. Abstracts are not distributed | page |
| [GBIF Backbone Taxonomy](https://doi.org/10.15468/39omei) | names of plants and bacteria in supplements; check of plant synonyms in cosmetics | CC BY 4.0 | API |
| [LIPID MAPS](https://www.lipidmaps.org) | lipid classes | CC BY 4.0 | search |
| [RCSB Protein Data Bank](https://www.rcsb.org/pages/usage-policy) | pictures of protein structures | CC0 1.0 for the PDB data files; the images from its structure pages are available under the same conditions. Asks for credit to the authors of the structure and to RCSB PDB | page |
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) | common names of cosmetic ingredients (some are from CosIng), substances and the plants and materials in supplements, plant families, links | CC0 1.0 | page |
| [Wikipedia](https://en.wikipedia.org/wiki/Wikipedia:Copyrights), English | short texts about foods, plants and compounds in the web app; current Latin names of plants | CC BY-SA 4.0 | page |
| [Wikimedia Commons](https://commons.wikimedia.org) | pictures | separate for each file | per file |
| EU food and cosmetics law ([EUR-Lex](https://eur-lex.europa.eu)) | allergen lists | facts from legislation; the EUR-Lex notice was not checked | not checked |

### Where FooDB's values come from

FooDB collected its amounts from other databases and from publications. `source_reference.parquet` names the origin of every
record that is not a FooDB prediction. The values here were taken from FooDB, not from these databases:

| Origin | Terms | Checked |
|---|---|---|
| [USDA FoodData Central](https://fdc.nal.usda.gov) | public domain, CC0 1.0 | search |
| [Danish food composition database, DTU](https://fcdb.fooddata.dk) | version 6.1 (2026, [doi:10.11583/DTU.32312844](https://doi.org/10.11583/DTU.32312844)): CC BY 4.0, Marija Langwagen, Jette Jakobsen and Anders Poulsen, National Food Institute, Technical University of Denmark. The values of FooDB differ from it in places and probably come from an older edition, for which no licence was found; some values are borrowed from other databases or estimated | page |
| [Dr. Duke's Phytochemical and Ethnobotanical Databases](https://phytochem.nal.usda.gov) | CC0 1.0 | search |
| [Phenol-Explorer](http://phenol-explorer.eu/cite_us) | free; commercial use and redistribution need the authors' permission and credit | page |

HMDB: earlier builds took ClassyFire families from HMDB files. They were replaced with data fetched from ClassyFire,
and the report views contain none of them. HMDB itself is CC BY-NC 4.0 according to its About page (search).

## Required citations and notices

- **FooDB**: www.foodb.ca. Data licensed under CC BY-NC 4.0. Changed: units and quantities corrected by documented
  rules, records relinked to merged substances.
- **ClassyFire**: Djoumbou Feunang Y. et al. ClassyFire: automated chemical classification with a comprehensive,
  computable taxonomy. *J Cheminform* 8, 61 (2016). https://doi.org/10.1186/s13321-016-0174-y
- **USDA**: U.S. Department of Agriculture, Agricultural Research Service, Beltsville Human Nutrition Research Center.
  FoodData Central. https://fdc.nal.usda.gov/
- **DTU**: Danish food composition database, National Food Institute, Technical University of Denmark.
  https://fcdb.fooddata.dk
- **Dr. Duke's**: U.S. Department of Agriculture, Agricultural Research Service. Dr. Duke's Phytochemical and
  Ethnobotanical Databases. https://doi.org/10.15482/USDA.ADC/1239279
- **Phenol-Explorer**: Neveu V. et al. Phenol-Explorer: an online comprehensive database on polyphenol contents in foods.
  *Database* (2010). https://pubmed.ncbi.nlm.nih.gov/20428313/
- **GBIF**: GBIF Secretariat (2023). GBIF Backbone Taxonomy. Checklist dataset https://doi.org/10.15468/39omei
- **CosIng**: © European Union, CosIng database, snapshot of 2026-05-22. CosIng is informative and has no legal value; an
  INCI name in it does not mean that the ingredient is approved.
- **EU Register of health claims**: © European Union, snapshot of 2026-12-25, and the legal acts it names (EUR-Lex). Only
  the Official Journal of the European Union is authentic. Changed: HTML and footnote marks removed, claims linked to
  substances; authorised claims are quoted from the legal acts, not from the register.
- **Crossref**: titles and DOIs of the EFSA opinions behind the health claims, from the Crossref REST API,
  https://www.crossref.org/documentation/retrieve-metadata/rest-api/
- **Opinions on cosmetic ingredients**: Scientific Committee on Consumer Safety (SCCS) and its predecessors SCCP and SCCNFP,
  © European Union, CC BY 4.0, https://commission.europa.eu/legal-notice_en, snapshot of 2026-12-25. Only titles, numbers,
  dates and links. Changed: titles cut out of the lists' entries, opinions linked to ingredients. The opinions are those of
  the independent committees, not necessarily the position of the European Commission.
- **NLM**: data from MeSH, PubMed, PubChem and NCBI Taxonomy, courtesy of the U.S. National Library of Medicine. The
  copies here may not reflect the most current data available from NLM. NLM does not endorse this project.
- **DSLD**: NIH Office of Dietary Supplements, Dietary Supplement Label Database. Label statements are the
  manufacturers'; ODS does not verify them and listing a product is not an endorsement.
- **Wikipedia**: the texts are the first sentences of English Wikipedia articles, shortened, by the Wikipedia contributors,
  under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each text names its article and revision; the
  article's history lists the authors.
- **Open Food Facts**: Contains information from [Open Food Facts](https://world.openfoodfacts.org), which is made
  available here under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Pictures

Each picture has its own licence, given with its credit. None is under the MIT licence of the code.

| Pictures | From | Licence |
|---|---|---|
| Old illustrations of foods | Wikimedia Commons | public domain, CC0, CC BY or CC BY-SA, separate for each |
| New drawings of foods and of some plants in cosmetics | made for IngreScope, drawn by a program in the style of a hand-coloured engraving | see "Pictures" in `DATA_LICENSE.md` |
| Old plates of plants in cosmetics | Wikimedia Commons | separate for each |
| Botanical plates of supplements | Wikimedia Commons | separate for each |
| Structural formulas | PubChem, unchanged | as PubChem, above |
| 3D structures of enzymes and other proteins | RCSB PDB (RCSB.org), unchanged | as RCSB Protein Data Bank, above |

- **Credits:** `food_picture.parquet` and `plant_picture.parquet` give the title, creator and licence of every picture, and
  the source page and changes of those from Wikimedia Commons. `protein_picture.parquet` gives the PDB ID and the paper of
  each protein structure. The web app shows the credit with the picture and lists all of them on its Sources page. The `picture_*` columns of `supplement.parquet` give the creator, licence and source page of the plates.
- **The new drawings are not historical plates.** Their creator field says so. They show what a food or a plant looks like in general
  and are not for identifying a species.
- **Changes:** the old illustrations and the botanical plates were scaled down, and dark scan borders were cropped from
  some of the food illustrations.
- **Share-alike:** a picture under CC BY-SA stays under the same licence. If you share a changed version, it has to be
  under that licence or one that Creative Commons lists as compatible.
- **Public domain** is what Wikimedia Commons states for the file. It was not checked separately for each country. "No
  restrictions" is the statement of the institution that published the picture on Flickr Commons.
- **No endorsement:** the creators have no connection with IngreScope.

A food picture shows either the food or the plant or animal that it comes from; the `depicts` column says which.

## How Open Food Facts sits beside non-commercial data

ODbL is a share-alike licence, so its data cannot be mixed into a CC BY-NC table. ODbL section 4.5 allows it to stand
beside independent databases as part of a collection. For this reason:

1. Open Food Facts data stays in its own files, with only the matched `substance_id` added, and those files are ODbL.
2. No other file contains names, counts or percentages derived from it.
3. Pages that show it carry the notice above.

## What is left out, and why

| Left out | Reason |
|---|---|
| CAS Registry Numbers | CAS policy restricts publishing large collections of them. The only exceptions: the web app shows the number that CosIng gives for a cosmetic ingredient, and a number quoted in a publication's own title stays |
| CosIng's descriptions of the ingredients | no terms for these texts were found |
| FooDB's list of publications about substances, with abstracts | possible publisher copyright of the abstracts; the web app links to a PubMed search instead. The sources of the amounts in foods stay |
| FooDB pictures | no licence data for each picture |
| Raw source files | download them from the source |
| DrugBank, KEGG, BRENDA | restricted licences; never used |

## Software in the web app

DuckDB, its Parquet reader and the JavaScript packages keep their own permissive licences. Their notices are in the app's
`THIRD_PARTY_NOTICES.txt`.
