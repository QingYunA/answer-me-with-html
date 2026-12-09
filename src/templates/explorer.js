// explorer: an explorer page. Its HTML is the Document view: a doc page whose levels carry their level ID and whose intro opens the body, so the
// explorer view (src/runtime/explorer-*.js) can lay the same elements out as a canvas and a sidebar. The labels the view needs ride on <main>.
import { doc } from './doc.js';
import { esc } from '../svg/text.js';

export const explorer = (page) => {
  const { introHtml, ui } = page;
  const labels = esc(JSON.stringify({ ...ui.explorer, levels: ui.toc }));
  return doc({ ...page, introHtml: '' }, {
    main: 'am-doc am-explorer',
    mainAttrs: ` data-ex="${labels}"`,
    lead: introHtml ? `<div class="am-intro am-md am-doc-lead">${introHtml}</div>\n` : '',
    panelAttrs: (p) => ` data-level="${esc(p.id)}"${p.parent ? ` data-parent="${esc(p.parent)}"` : ''}`,
  });
};
