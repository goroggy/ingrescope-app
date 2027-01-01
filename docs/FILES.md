# Files and columns

## allergen.parquet (95 rows)

- `allergen_id`: int32
- `allergen_name`: string
- `allergen_domain`: string
- `allergen_grain`: string
- `legal_source`: string
- `wikipedia_article`: string
- `pubchem_cid`: string
- `picture_food_id`: int32
- `picture_plant_file`: string

## cosmetic.parquet (32,876 rows)

- `cosmetic_ingredient_id`: int32
- `inci_name`: string
- `function_primary`: string
- `function_all`: string
- `ec_no`: string
- `substance_id`: int32
- `status`: string
- `max_concentration`: string
- `is_allergen`: bool
- `allergen_basis`: string
- `restriction_note`: string
- `cas_rn`: string
- `cosing_id`: int32
- `formula_cid`: int32
- `picture_food_id`: int32
- `picture_plant_file`: string
- `english_name`: string
- `organism`: string
- `organism_synonym`: string
- `family`: string
- `wikipedia_article`: string
- `made_from`: string
- `is_same_substance`: bool
- `protein_pdb_id`: string

## cosmetic_annex.parquet (2,694 rows)

- `cosmetic_ingredient_id`: int32
- `position`: int32
- `annex`: string
- `entry_number`: string
- `status`: string
- `origin`: string
- `relation`: string
- `condition_text`: string
- `entry_subject`: string
- `max_concentration`: string
- `product_types`: string
- `conditions_of_use`: string
- `warning_label`: string
- `effective_from`: date32[day]
- `entry_note`: string

## cosmetic_opinion.parquet (620 rows)

- `opinion_id`: string
- `committee`: string
- `opinion_number`: string
- `title`: string
- `document_type`: string
- `opinion_status`: string
- `comments_until`: string
- `adopted_on`: string
- `final_version_on`: string
- `opinion_url`: string
- `snapshot_date`: string

## cosmetic_opinion_ingredient.parquet (1,183 rows)

- `opinion_id`: string
- `cosmetic_ingredient_id`: int32
- `relation`: string

## cosmetic_regulation.parquet (3,393 rows)

- `substance_id`: int32
- `status`: string
- `entry_number`: string
- `entry_subject`: string
- `authorization_scope`: string
- `max_concentration`: string
- `conditions_of_use`: string
- `warning_label`: string
- `effective_from`: date32[day]

## cosmetic_source.parquet (19,790 rows)

- `cosmetic_ingredient_id`: int32
- `position`: int32
- `kind`: string
- `source_name`: string
- `organism`: string
- `wikipedia_article`: string
- `picture_food_id`: int32
- `picture_plant_file`: string

## doubt.parquet (76 rows)

- `doubt`: string
- `reason`: string

## food.parquet (992 rows)

- `food_id`: int32
- `food_name`: string
- `food_group`: string
- `food_subgroup`: string
- `scientific_name`: string
- `english_common_name`: string
- `taxon_phylum`: string
- `taxon_class`: string
- `taxon_order`: string
- `taxon_family`: string
- `taxon_genus`: string
- `taxon_phylum_english_name`: string
- `taxon_class_english_name`: string
- `taxon_order_english_name`: string
- `taxon_family_english_name`: string
- `taxon_genus_english_name`: string
- `food_source_page_url`: string
- `wikipedia_article`: string

## food_allergen.parquet (259 rows)

- `food_id`: int32
- `allergen_id`: int32
- `allergen_name`: string

## food_picture.parquet (992 rows)

- `food_id`: int64
- `file`: string
- `depicts`: string
- `subject`: string
- `title`: string
- `creator`: string
- `license`: string
- `license_url`: string
- `source_url`: string
- `changes`: string

## health_claim.parquet (2,337 rows)

- `claim_code`: string
- `claim_status`: string
- `legal_basis`: string
- `subject_text`: string
- `claim_text`: string
- `conditions_of_use`: string
- `restriction_of_use`: string
- `footnote_text`: string
- `wording_source`: string
- `wording_act`: string
- `non_authorisation_reason`: string
- `register_note`: string
- `health_relationship`: string
- `entry_ids`: string
- `protected_for`: string
- `protected_until`: string
- `register_url`: string
- `snapshot_date`: string

## health_claim_reference.parquet (3,016 rows)

- `claim_code`: string
- `reference_type`: string
- `reference_order`: int32
- `reference_text`: string
- `reference_url`: string
- `doi_url`: string
- `title`: string

## health_claim_substance.parquet (878 rows)

- `claim_code`: string
- `substance_id`: int32
- `relation`: string

## occurrence.parquet (5,330,328 rows)

- `substance_id`: int32
- `food_id`: int32
- `quantity_value`: double
- `quantity_low`: double
- `quantity_high`: double
- `quantity_unit`: string
- `analysis_method`: string
- `is_unit_doubtful`: bool
- `is_dryness_unknown`: bool
- `doubt`: string
- `reference_id`: int32
- `status`: string
- `is_absent`: bool

## off_product.parquet (787,117 rows)

- `substance_id`: int32
- `code`: string
- `product_name`: string
- `brands`: string
- `countries`: string
- `matched_ingredient`: string
- `percent_estimate`: double

## plant_picture.parquet (1,576 rows)

- `file`: string
- `subject`: string
- `subject_note`: string
- `title`: string
- `creator`: string
- `license`: string
- `license_url`: string
- `source_url`: string
- `changes`: string

## protein_picture.parquet (70 rows)

- `pdb_id`: string
- `file`: string
- `subject`: string
- `is_example`: bool
- `method`: string
- `title`: string
- `creator`: string
- `license`: string
- `license_url`: string
- `source_url`: string
- `changes`: string

## separate_record.parquet (16 rows)

- `substance_id`: int32
- `other_id`: int32
- `is_other_total`: bool

## source_reference.parquet (17,325 rows)

- `reference_id`: int32
- `kind`: string
- `reference`: string
- `url`: string
- `doi_url`: string

## substance.parquet (71,381 rows)

- `substance_id`: int32
- `substance_name`: string
- `substance_kind`: string
- `pubchem_cid`: string
- `unii`: string
- `inci_name`: string
- `iupac_name`: string
- `chem_kingdom`: string
- `chem_superclass`: string
- `chem_class`: string
- `chem_subclass`: string
- `is_allergen`: bool
- `common_name`: string
- `wikipedia_article`: string
- `picture_food_id`: int32
- `picture_plant_file`: string
- `protein_pdb_id`: string
- `food_count`: int32
- `unmeasured_food_count`: int32
- `supplement_product_count`: int32
- `cosmetic_count`: int32

## substance_allergen.parquet (117 rows)

- `substance_id`: int32
- `allergen_id`: int32

## substance_function.parquet (1,559 rows)

- `substance_id`: int32
- `function_name`: string

## supplement.parquet (70,164 rows)

- `supplement_id`: int32
- `label_name`: string
- `category`: string
- `ingredient_group`: string
- `typical_dose_min`: double
- `typical_dose_median`: double
- `typical_dose_max`: double
- `dose_unit`: string
- `substance_id`: int32
- `species`: string
- `picture_file`: string
- `picture_page_url`: string
- `picture_creator`: string
- `picture_license`: string
- `product_count`: int32
- `protein_pdb_id`: string

## supplement_dose.parquet (2,019,402 rows)

- `supplement_id`: int32
- `label_id`: int32
- `dose_quantity`: double
- `dose_unit`: string

## supplement_label.parquet (214,764 rows)

- `label_id`: int32
- `product_name`: string
- `brand_name`: string

## supplement_source.parquet (40,857 rows)

- `supplement_id`: int32
- `position`: int32
- `source_name`: string
- `organism`: string
- `wikipedia_article`: string
- `picture_food_id`: int32
- `picture_plant_file`: string

## synonym.parquet (48,657 rows)

- `substance_id`: int32
- `synonym`: string

## wikipedia_text.parquet (8,463 rows)

- `title`: string
- `article`: string
- `text`: string
- `revision`: string
- `license`: string
- `license_url`: string
