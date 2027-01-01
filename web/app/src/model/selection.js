// What is chosen in one filter list: a Map from key to value. Every filter list follows the rule in pick().

export const pathKey = (path) => JSON.stringify(path);
export const pathSelection = (...paths) => new Map(paths.map((path) => [pathKey(path), path]));

// A plain pick chooses only that item, or nothing if it was the only one. An adding pick switches that item on or off.
export function pick(selected, key, value, isAdding) {
  if (!isAdding)
    return selected.size === 1 && selected.has(key) ? new Map() : new Map([[key, value]]);
  const next = new Map(selected);
  if (!next.delete(key))
    next.set(key, value);
  return next;
}
