// Theme CSS: each theme's tokens become CSS variables under html[data-theme="<name>"], so switching themes only switches data-theme.
// Component styles (base.css, video.css) reference only variables; a theme's decoration css is scoped to its own root selector.
// Each theme provides light / dark values; auto mode follows the system prefers-color-scheme.

import { BASE_CSS, TABLE_CSS, DIFF_CSS, DELTA_CSS, STEPS_CSS, EXPLORER_CSS, RTL_CSS, CHART_CSS, SUBTITLE_CSS, IMAGE_LIGHTBOX_CSS, MATH_CSS, FONT_CSS, VIDEO_CSS, UPDATE_CSS, CLOSE_AFTER_CSS } from '../assets.js';
import { themes } from './registry.js';
import { fontLanguages, langSelector } from './fonts.js';
import { typeScaleCss } from './type-scale.js';

const block = (selector, vars) =>
  `${selector} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;

function tokenCss(sel, { common = {}, light = {}, dark = {} }, fixedMode) {
  // Each mode block also sets color-scheme (#395): it tells the browser which native UI (scrollbar, form controls) to draw.
  // auto says "light dark" outside the media query, so the browser follows the system the way the tokens below follow the query.
  const baseScheme = fixedMode === 'dark' ? 'dark' : 'light';
  const parts = [
    block(`${sel}, ${sel}[data-mode="light"]`, { 'color-scheme': baseScheme, ...common, ...light }),
    block(`${sel}[data-mode="dark"]`, { 'color-scheme': 'dark', ...dark }),
    block(`${sel}[data-mode="auto"]`, { 'color-scheme': 'light dark' }),
  ];
  if (Object.keys(dark).length) {
    parts.push(`@media (prefers-color-scheme: dark) {\n${block(`${sel}[data-mode="auto"]`, dark)}\n}`);
  }
  return parts.join('\n');
}

const pageSel = (t) => `html[data-theme="${t.name}"]`;
const videoSel = (t) => `html[data-video][data-theme="${t.name}"]`;
const scoped = (css, sel) => css.replace(/&/g, sel);

// Languages with their own fonts (src/languages): their fonts come before the Chinese ones, because a named Chinese font overrides the language.
// [data-theme][data-mode] makes the selector more specific than every theme's tokens, so it works wherever it is placed.
const languageFontCss = () => fontLanguages().map((l) => block(langSelector(l, 'html', '[data-theme][data-mode]'), { '--font-sans': l.fonts.sans }));

// A theme that sets its own sans font keeps it on those pages: same selector shape as languageFontCss plus the theme name, so it wins.
const ownLanguageFont = (t) => fontLanguages().map((l) => block(langSelector(l, 'html', `[data-theme="${t.name}"][data-mode]`), { '--font-sans': t.tokens.common['--font-sans'] }));

// list: the page themes the page carries (default: the built-in ones). diff: the page has a diff block, delta: a diagram with change markers;
// their styles come with the base ones. rtl: the page language is written right to left. base.css already uses logical properties;
// rtl.css holds only what they cannot express (code stays left to right, label fonts, mirrored offsets). math: the page has a formula (src/math.js);
// it carries the Temml styles with their font, about 20 KB, so a page without math does not. chart: the page has a chart (src/components/chart.js); it carries chart.css. subtitle: a flow node has a subtitle; it carries subtitle.css. steps: the page has a steps block (src/steps-panel.js); it carries steps.css. explorer: the page is an explorer page (src/explorer.js); it carries explorer.css.
// image: the page has an image; a click opens it at full size, so the page carries its viewer styles.
// table: a Markdown table opted in to sort / filter, so its controls and print rules come with it. update: the page has the new-version button;
// closeAfter: the page closes its tab after the reply is copied (the close_after_reply setting). fonts: every theme in list that names a
// shipped font (`font`) brings its face, one copy per font, so the picker can switch to it; a page that carries no such theme stays
// as small as before. A video page turns fonts off, because its player never switches theme.
// scale: the reader's text size. It sets --am-scale after the type scale (src/themes/type-scale.js), which every page size multiplies; 1 adds nothing.
export function pageCss(list = themes('page'), { diff = false, delta = false, rtl = false, math = false, chart = false, subtitle = false, steps = false, explorer = false, image = false, table = false, update = false, closeAfter = false, fonts = true, scale = 1 } = {}) {
  const decorations = list.filter((t) => t.css).map((t) => scoped(t.css, pageSel(t)));
  const fontFaces = fonts ? [...new Set(list.map((t) => t.font).filter((f) => f && FONT_CSS[f]))].map((f) => FONT_CSS[f]) : [];
  const ownFonts = list.filter((t) => t.ownFont).flatMap(ownLanguageFont);
  return [list.map((t) => tokenCss(pageSel(t), t.tokens, t.mode)).join('\n\n'), ...languageFontCss(), ...ownFonts, typeScaleCss(), ...(scale === 1 ? [] : [`html { --am-scale: ${scale}; }`]), BASE_CSS, ...(math ? [MATH_CSS] : []), ...(chart ? [CHART_CSS] : []), ...(subtitle ? [SUBTITLE_CSS] : []), ...(table ? [TABLE_CSS] : []), ...(diff ? [DIFF_CSS] : []), ...(delta ? [DELTA_CSS] : []), ...(steps ? [STEPS_CSS] : []), ...(explorer ? [EXPLORER_CSS] : []), ...(image ? [IMAGE_LIGHTBOX_CSS] : []), ...(update ? [UPDATE_CSS] : []), ...(closeAfter ? [CLOSE_AFTER_CSS] : []), ...(rtl ? [RTL_CSS] : []), ...fontFaces, ...decorations].join('\n\n');
}

// list: the video themes the player carries (default: the built-in ones). rtl: the video language is written right to left; the page
// styles bring rtl.css (its html[dir="rtl"][data-video] block mirrors the player), and a theme's video.rtlCss mirrors what its own css places.
// The player has no theme picker, so its page styles carry no font face (pageCss fonts: false).
export function videoCss(list = themes('video'), { diff = false, delta = false, rtl = false, chart = false, subtitle = false } = {}) {
  const parts = list.filter((t) => t.video).flatMap((t) => [
    t.video.tokens ? tokenCss(videoSel(t), t.video.tokens, t.mode) : '',
    t.video.css ? scoped(t.video.css, videoSel(t)) : '',
    rtl && t.video.rtlCss ? scoped(t.video.rtlCss, videoSel(t)) : '',
  ]).filter(Boolean);
  return [pageCss(list.filter((t) => t.scope.includes('page')), { diff, delta, rtl, chart, subtitle, fonts: false }), VIDEO_CSS, ...parts].join('\n\n');
}
