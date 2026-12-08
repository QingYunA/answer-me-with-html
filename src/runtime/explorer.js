// Explorer pages (src/explorer.js): the arrow keys and Esc pressed inside a step's details belong to what has the focus there (a link, an ask
// option, a table), not to the steps block around them (src/runtime/steps.js). The key stops here, after the target has handled it, so its
// default action still runs.
(() => {
  for (const details of document.querySelectorAll('.am-steps-details')) {
    details.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Escape') e.stopPropagation();
    });
  }
})();
