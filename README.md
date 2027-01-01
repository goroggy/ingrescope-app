# IngreScope

IngreScope shows which substances people meet in foods, dietary supplements and cosmetics. It brings public databases together around one list of substances, so that a vitamin on a supplement label, the
same vitamin in a food and its entry in EU cosmetics law can be seen side by side.

**LLM-ready:** the web app ships with an [llms.txt](https://llmstxt.org) that leads AI agents to the documentation in
Markdown and to the data in Parquet, with the licence and the difference between recorded and estimated values spelled
out.

**Open the app: https://goroggy.github.io/ingrescope-app/**

It is a non-commercial research and information tool. It is not medical, dietary, toxicological or regulatory advice.

## What it covers

| Area | Source | Size |
|---|---|---|
| Foods | FooDB | 992 foods, 5.3 million food-substance records |
| Supplements | NIH DSLD | 70,164 ingredient names, 2.0 million product-ingredient rows |
| Cosmetics | EU CosIng | 32,876 INCI ingredients, 3,393 annex entries |
| Packaged foods | Open Food Facts | 787,117 product-substance rows |

Many FooDB records are predictions, not measurements. Read [Docs/DATA_DICTIONARY.md](Docs/DATA_DICTIONARY.md) for this and
the other known limits before you use the data. In a random sample of 200 measured substances, 19 had an error (9.5%; 95% interval 6.2 to 14.4%);
for 10 of them it was visible in the published data. Those were corrected or marked; others surely remain.

## This repository

- `web/`: the web app. It needs no server and draws everything in the browser from data files
- [Docs/DATA_DICTIONARY.md](Docs/DATA_DICTIONARY.md): tables, columns, how links were made, known defects
- [ATTRIBUTION.md](ATTRIBUTION.md): sources and their terms

The branch `gh-pages` holds the published app with its data files and pictures. They have their own licences, see below.

The scripts that collect, clean and link the source data are not published.

## Data and citation

Görög, G. (2027). *IngreScope: substances in foods, dietary supplements and cosmetics* (version 1.0.3) [Data set]. Zenodo.
https://doi.org/10.5281/zenodo.25869094

If this address does not open, the data package has not been released there yet.

## Contact

Found an error, have a question, or hold the rights to something shown here? Write to gorog.gyorgy@semmelweis.hu.

## Licences

The code of the web app is under the MIT licence (`LICENSE`). The data is not: the compiled tables are CC BY-NC 4.0, the Open Food Facts
files are ODbL, and every picture has its own licence. See [DATA_LICENSE.md](DATA_LICENSE.md) and
[ATTRIBUTION.md](ATTRIBUTION.md).
