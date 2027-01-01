import{r as e}from"./nameOrder-0lONSBWp.js";import{B as t,G as n,Y as r,q as i}from"./dom-w7PIs7_R.js";var a=[`health_claim`,`health_claim_substance`,`health_claim_reference`,`substance`],o=({search:e,status:r,basis:i,subject:a})=>[...n(e,[`subject_text`,`claim_text`,`claim_code`,`linked_names`]),...t(`claim_status`,r),...t(`legal_basis`,i),...t(`subject_text`,a)];async function s(e,t){if(!t.length)return t;let n=await e(`
    SELECT * FROM health_claim_reference WHERE claim_code IN (${i(t.map(e=>e.claim_code))})
    ORDER BY reference_type, reference_order`);return t.map(e=>({...e,references:n.filter(t=>t.claim_code===e.claim_code)}))}async function c({query:t}){await t(`
    CREATE OR REPLACE TEMP TABLE searchable_claim AS SELECT *, coalesce((
      SELECT string_agg(substance_name, ' ') FROM health_claim_substance JOIN substance USING (substance_id)
      WHERE health_claim_substance.claim_code = health_claim.claim_code), '') AS linked_names FROM health_claim`);let n=(e,n,i,a)=>t(`
    SELECT ${e} AS value, count(*) AS count FROM searchable_claim
    ${r(o({...n,[i]:new Map}))} GROUP BY ${e} ORDER BY ${a}`);return{statuses:e=>n(`claim_status`,e,`status`,`value`),bases:e=>n(`legal_basis`,e,`basis`,`value`),subjects:(n,i)=>e(t,`
      SELECT subject_text AS value, name_key, count(*) AS count FROM searchable_claim
      ${r(o({...n,subject:new Map}))} GROUP BY subject_text, name_key`,i,{name:`value`,usual:`count DESC, value`}),list:async(e,{limit:n})=>{let a=await t(`
        SELECT * EXCLUDE (linked_names, name_key), count(*) OVER () AS match_count FROM searchable_claim ${r(o(e))}
        ORDER BY claim_status, subject_text, claim_code LIMIT ${n}`);if(!a.length)return a;let c=await t(`
        SELECT claim_code, relation, substance_id, substance_name FROM health_claim_substance JOIN substance USING (substance_id)
        WHERE claim_code IN (${i(a.map(e=>e.claim_code))}) ORDER BY substance_name, substance_id`);return(await s(t,a)).map(e=>({...e,substances:c.filter(t=>t.claim_code===e.claim_code)}))}}}export{s as n,c as r,a as t};