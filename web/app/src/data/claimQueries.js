// All SQL of the EU Health Claims page.
import { orderedList } from "./nameOrder.js";
import { anyOf, searchConditions, textList, whereClause } from "./sql.js";

export const CLAIM_TABLES = ["health_claim", "health_claim_substance", "health_claim_reference", "substance"];

const conditions = ({ search, status, basis, subject }) => [
  ...searchConditions(search, ["subject_text", "claim_text", "claim_code", "linked_names"]),
  ...anyOf("claim_status", status), ...anyOf("legal_basis", basis), ...anyOf("subject_text", subject),
];

// Adds the opinions and legal acts behind each claim.
export async function claimsWithReferences(query, claims) {
  if (!claims.length)
    return claims;
  const references = await query(`
    SELECT * FROM health_claim_reference WHERE claim_code IN (${textList(claims.map((claim) => claim.claim_code))})
    ORDER BY reference_type, reference_order`);
  return claims.map((claim) => ({ ...claim, references: references.filter((row) => row.claim_code === claim.claim_code) }));
}

export async function createClaimQueries({ query }) {
  // A claim is also found by the name of the ingredient it is linked to.
  await query(`
    CREATE OR REPLACE TEMP TABLE searchable_claim AS SELECT *, coalesce((
      SELECT string_agg(substance_name, ' ') FROM health_claim_substance JOIN substance USING (substance_id)
      WHERE health_claim_substance.claim_code = health_claim.claim_code), '') AS linked_names FROM health_claim`);
  // A facet leaves out its own filter, so its other choices stay visible.
  const facet = (column, filter, own, order) => query(`
    SELECT ${column} AS value, count(*) AS count FROM searchable_claim
    ${whereClause(conditions({ ...filter, [own]: new Map() }))} GROUP BY ${column} ORDER BY ${order}`);
  return {
    statuses: (filter) => facet("claim_status", filter, "status", "value"),
    bases: (filter) => facet("legal_basis", filter, "basis", "value"),
    subjects: (filter, order) => orderedList(query, `
      SELECT subject_text AS value, name_key, count(*) AS count FROM searchable_claim
      ${whereClause(conditions({ ...filter, subject: new Map() }))} GROUP BY subject_text, name_key`, order, { name: "value", usual: "count DESC, value" }),

    // Authorised claims first, then the refused and the revoked ones.
    list: async (filter, { limit }) => {
      const rows = await query(`
        SELECT * EXCLUDE (linked_names, name_key), count(*) OVER () AS match_count FROM searchable_claim ${whereClause(conditions(filter))}
        ORDER BY claim_status, subject_text, claim_code LIMIT ${limit}`);
      if (!rows.length)
        return rows;
      const links = await query(`
        SELECT claim_code, relation, substance_id, substance_name FROM health_claim_substance JOIN substance USING (substance_id)
        WHERE claim_code IN (${textList(rows.map((row) => row.claim_code))}) ORDER BY substance_name, substance_id`);
      return (await claimsWithReferences(query, rows)).map((row) => (
        { ...row, substances: links.filter((entry) => entry.claim_code === row.claim_code) }));
    },
  };
}
