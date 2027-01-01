// Fatty acids that the source names by a bare code, such as "18:1 undifferentiated", and how the app calls them.
// The code is the number of carbon atoms and of double bonds. Measured in USDA's own table (SR Legacy): an "undifferentiated"
// 16:1, 18:1, 18:2, 18:3 or 22:1 is the sum of the isomers that USDA gives beside it, in 95 to 100% of the foods that have them.
const TOGETHER = { detail: "isomers not distinguished", hint: "The source gives one amount for its isomers together and does not say how much belongs to which." };
const UNSAID = { detail: "isomer not stated", hint: "The source does not say which isomer or isomers it means." };
const STRAIGHT = { detail: null, hint: null };
const MARKED_I = { detail: "marked “i” in the source", hint: "The source marks it with an “i”, and its data do not explain the letter." };
const shaped = (detail) => ({ detail, hint: `Of its isomers the source counts only the ${detail} form here.` });
const omega = (place, more = "") => ({ detail: `n-${place}${more}`, hint: `n-${place}: the first double bond is at carbon atom ${place}, counted from the end of the chain.` });
const withGroup = (group) => ({ detail: group, hint: `It also carries ${group === "oxo" ? "an oxo" : "a hydroxy"} group.` });

// Recorded name, code, what else the name says.
const ENTRIES = [
  ["13:0", "13:0", STRAIGHT],
  ["14:1", "14:1", UNSAID], ["15:1", "15:1", UNSAID], ["17:1", "17:1", UNSAID], ["18:4", "18:4", UNSAID], ["20:1", "20:1", UNSAID],
  ["21:5", "21:5", UNSAID], ["22:4", "22:4", UNSAID],
  ["16:1 undifferentiated", "16:1", TOGETHER], ["18:1 undifferentiated", "18:1", TOGETHER], ["18:2 undifferentiated", "18:2", TOGETHER],
  ["18:3 undifferentiated", "18:3", TOGETHER], ["20:3 undifferentiated", "20:3", TOGETHER], ["20:4 undifferentiated", "20:4", TOGETHER],
  ["22:1 undifferentiated", "22:1", TOGETHER],
  ["16:1 c", "16:1", shaped("cis")], ["18:1 c", "18:1", shaped("cis")], ["22:1 c", "22:1", shaped("cis")], ["24:1 c", "24:1", shaped("cis")],
  ["16:1 t", "16:1", shaped("trans")], ["18:1 t", "18:1", shaped("trans")], ["22:1 t", "22:1", shaped("trans")], ["18:2 t,t", "18:2", shaped("trans,trans")],
  ["18:2 t not further defined", "18:2", { detail: "trans, not further defined", hint: "The source counts trans isomers here and does not say which." }],
  ["18:2 CLAs", "18:2", { detail: "conjugated, CLA", hint: "Conjugated linoleic acids: only one single bond lies between the two double bonds.", literature: "conjugated linoleic acid" }],
  ["18:2 i", "18:2", MARKED_I], ["18:3i", "18:3", MARKED_I],
  ["20:2 n-6 c,c", "20:2", omega(6, " cis,cis")], ["20:3 n-3", "20:3", omega(3)], ["20:3 n-6", "20:3", omega(6)],
  ["C22:1, n-11", "22:1", omega(11)], ["C24:1, n-9", "24:1", omega(9)],
  ["C20:1 c5", "20:1", { detail: "cis-5", hint: "The double bond is at carbon atom 5, in the cis form." }],
  ["C17:1, hydroxy", "17:1", withGroup("hydroxy")], ["C19:1, hydroxy", "19:1", withGroup("hydroxy")],
  ["C19:0, oxo", "19:0", withGroup("oxo")], ["C21:0, oxo", "21:0", withGroup("oxo")],
];

const bondsText = (count) => (count === 0 ? "no double bond" : `${count} double bond${count === 1 ? "" : "s"}`);

export const FATTY_ACIDS = ENTRIES.map(([recordedName, code, { detail, hint, literature = `C${code}` }]) => {
  const [carbons, bonds] = code.split(":").map(Number);
  return {
    recordedName, literature, name: `Fatty acid ${code}${detail === null ? "" : ` (${detail})`}`,
    explanation: `${code} means ${carbons} carbon atoms and ${bondsText(bonds)}.${hint === null ? "" : ` ${hint}`}`,
  };
});

// undefined for every other substance.
export const fattyAcidNamed = (name) => FATTY_ACIDS.find((entry) => entry.name === name);
