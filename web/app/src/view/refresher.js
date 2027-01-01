// Runs load -> render. Requests that arrive during a run are folded into one more run with the latest state.
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
// A page can have several refreshers; it is busy until the last one is done.
let runningCount = 0;

export function createRefresher({ load, render, onError }) {
  let isLoading = false;
  let isStale = false;
  return async function refresh() {
    isStale = true;
    if (isLoading)
      return;
    isLoading = true;
    runningCount += 1;
    document.body.setAttribute("aria-busy", "true");
    try {
      while (isStale) {
        isStale = false;
        const started = performance.now();
        render(await load());
        await nextPaint();
        performance.measure("filter", { start: started, duration: performance.now() - started });
      }
    } catch (error) {
      onError(error);
    } finally {
      isLoading = false;
      runningCount -= 1;
      if (runningCount === 0)
        document.body.removeAttribute("aria-busy");
    }
  };
}
