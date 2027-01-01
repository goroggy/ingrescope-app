import{r as e}from"./nameOrder-0lONSBWp.js";import{J as t,K as n,W as r,z as i}from"./dom-Cazxs_ur.js";var a=[`health_claim`,`health_claim_substance`,`health_claim_reference`,`substance`],o=({search:e,status:t,basis:n,subject:a})=>[...r(e,[`subject_text`,`claim_text`,`claim_code`,`linked_names`]),...i(`claim_status`,t),...i(`legal_basis`,n),...i(`subject_text`,a)];async function s(e,t){if(!t.length)return t;let r=await e(`
    SELECT * FROM health_claim_reference WHERE claim_code IN (${n(t.map(e=>e.claim_code))})
    ORDER BY reference_type, reference_order`);return t.map(e=>({...e,references:r.filter(t=>t.claim_code===e.claim_code)}))}async function c({query:r}){await r(`
    CREATE OR REPLACE TEMP TABLE searchable_claim AS SELECT *, coalesce((
      SELECT string_agg(substance_name, ' ') FROM health_claim_substance JOIN substance USING (substance_id)
      WHERE health_claim_substance.claim_code = health_claim.claim_code), '') AS linked_names FROM health_claim`);let i=(e,n,i,a)=>r(`
    SELECT ${e} AS value, count(*) AS count FROM searchable_claim
    ${t(o({...n,[i]:new Map}))} GROUP BY ${e} ORDER BY ${a}`);return{statuses:e=>i(`claim_status`,e,`status`,`value`),bases:e=>i(`legal_basis`,e,`basis`,`value`),subjects:(n,i)=>e(r,`
      SELECT subject_text AS value, name_key, count(*) AS count FROM searchable_claim
      ${t(o({...n,subject:new Map}))} GROUP BY subject_text, name_key`,i,{name:`value`,usual:`count DESC, value`}),list:async(e,{limit:i})=>{let a=await r(`
        SELECT * EXCLUDE (linked_names, name_key), count(*) OVER () AS match_count FROM searchable_claim ${t(o(e))}
        ORDER BY claim_status, subject_text, claim_code LIMIT ${i}`);if(!a.length)return a;let c=await r(`
        SELECT claim_code, relation, substance_id, substance_name FROM health_claim_substance JOIN substance USING (substance_id)
        WHERE claim_code IN (${n(a.map(e=>e.claim_code))}) ORDER BY substance_name, substance_id`);return(await s(r,a)).map(e=>({...e,substances:c.filter(t=>t.claim_code===e.claim_code)}))}}}export{s as n,c as r,a as t};