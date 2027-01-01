// The last part of a page's address, made from the name: "Watercress" is watercress, "β-Carotene" is beta-carotene.
const GREEK = {
  α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "epsilon", ζ: "zeta", η: "eta", θ: "theta", κ: "kappa", λ: "lambda", μ: "mu", µ: "mu", π: "pi", ρ: "rho", σ: "sigma",
  τ: "tau", φ: "phi", χ: "chi", ψ: "psi", ω: "omega",
};
const LONGEST = 80;

export function slugOf(name) {
  const plain = [...name.toLowerCase()].map((character) => GREEK[character] ?? character).join("").normalize("NFKD").replace(/\p{M}/gu, "");
  return plain.replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, LONGEST).replace(/^-+|-+$/g, "");
}

// Names that give the same address, such as (+)-Catechin and (-)-Catechin, or none at all, get the number of the row behind it.
export function assignSlugs(rows, id, name) {
  const sharing = Map.groupBy(rows, (row) => slugOf(row[name]));
  const slugs = new Map(rows.map((row) => {
    const slug = slugOf(row[name]);
    return [row[id], slug && sharing.get(slug).length === 1 ? slug : [slug, row[id]].filter(Boolean).join("-")];
  }));
  if (new Set(slugs.values()).size !== rows.length)
    throw new Error("Two pages have the same address");
  return slugs;
}
