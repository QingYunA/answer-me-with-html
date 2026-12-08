// explorer: the Document view of an explorer page. It is a doc page whose levels carry their level ID, so the explorer view of
// pull request 2b can lay the same elements out as a canvas and a sidebar (src/explorer.js builds each level's body).
import { doc } from './doc.js';
import { esc } from '../svg/text.js';

export const explorer = (page) => doc(page, { main: 'am-doc am-explorer', panelAttrs: (p) => ` data-level="${esc(p.id)}"` });
