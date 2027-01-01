// Evidence status of an occurrence, strongest first. The keys are the values of occurrence.status in the data files.
export const STATUSES = [
  { key: "quantified", label: "Quantified", hint: "A value is stored for this record." },
  { key: "detected", label: "Detected", hint: "Reported in a database, article, experiment or textbook, without a value." },
  { key: "unspecified", label: "Basis not stated", hint: "FooDB does not say what the record is based on." },
  { key: "estimated", label: "Estimated", hint: "Marked PREDICTED in FooDB: not observed in this food." },
];
// A measured zero, and every record of a food and a compound that only a measured zero speaks about (occurrence.is_absent).
export const ZERO = {
  key: "zero", label: "Recorded as zero",
  hint: "The source gives zero: none was found, less than the method can detect, or it takes for granted that this food has none. Estimates and records without a stated basis for the same food and compound are counted here too, because the zero outweighs them.",
};
// A record that is clearly doubtful, with an amount, a zero or neither, or a zero or a bare "detected" without a published source
// (occurrence.doubt; the reasons are in the table doubt).
export const DOUBTFUL = {
  key: "doubtful", label: "Doubtful or without a source",
  hint: "The record is clearly doubtful, for example because it is about another part of the plant, or it gives no amount above zero and FooDB names no source for it. The reason stands next to it.",
};
// Everything a reader can switch on and off, in the order of the switches.
export const KINDS = [...STATUSES, DOUBTFUL, ZERO];
// The kinds of records a page shows at first: amounts above zero without a doubt. Where FooDB names no original source, the amount says so. The others have to be switched on.
export const FIRST_KINDS = ["quantified"];
