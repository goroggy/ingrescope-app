// The one item picked in the main list of a page. It filters the other lists of the page like any other choice, and a
// second click on it lets it go. Its number is in the address, so a picked item can be linked to.
export function createPickedItem(pageName) {
  let id = null;
  let isLinked = false; // opened from an address or a link, not picked in the list
  const showInAddress = (method) => history[method](null, "", id === null ? `#/${pageName}` : `#/${pageName}/${id}`);

  return {
    id: () => id,
    toggle: (picked) => {
      id = picked === id ? null : picked;
      isLinked = false;
      showInAddress("pushState");
    },
    clear: () => {
      if (id === null)
        return;
      id = null;
      showInAddress("pushState");
    },
    open: (linked) => { id = linked; isLinked = true; },
    // An item that the filters exclude: a later filter lets it go, but a link to it wins over the earlier filters.
    // Returns whether the filters have to give way.
    exclude: (excluded) => {
      if (excluded !== id)
        return false; // Something else was picked while this was looked up.
      if (isLinked)
        return true;
      id = null;
      showInAddress("replaceState");
      return false;
    },
    filterChanged: () => { isLinked = false; },
  };
}

// The rows of the main list. The picked item stays at its place among them; one that is not there, because a link led to it, stands on top.
export const withPicked = (rows, picked, key) =>
  (picked === null || rows.some((row) => row[key] === picked[key]) ? rows : [picked, ...rows]);
