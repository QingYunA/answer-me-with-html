// esbuild plugin shared by the CLI bundle (scripts/build.mjs) and the website's browser engine (site/build.mjs).
// It replaces src/assets.js with inline strings, removing the runtime dependency on files on disk.
import { readFileSync } from 'node:fs';
import { composeRuntime, composeExplorer, unexport } from '../src/runtime/compose.js';
import { composeMathCss } from '../src/themes/math-css.js';
import { composeFontCss, FONT_NAMES } from '../src/themes/font-css.js';

// Normalize to LF so the bundle does not depend on the checkout's line-ending settings.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n?/g, '\n');

export const inlineAssets = {
  name: 'inline-assets',
  setup(b) {
    b.onLoad({ filter: /src[\\/]assets\.js$/ }, () => ({
      loader: 'js',
      contents: [
        `export const VERSION = ${JSON.stringify(JSON.parse(read('../package.json')).version)};`,
        `export const BASE_CSS = ${JSON.stringify(read('../src/themes/base.css'))};`,
        `export const WIDTH_CSS = ${JSON.stringify(read('../src/themes/reader-width.css'))};`,
        `export const WIDTH_JS = ${JSON.stringify(read('../src/runtime/reader-width.js'))};`,
        `export const RUNTIME_JS = ${JSON.stringify(composeRuntime((file) => read(`../src/runtime/${file}`)))};`,
        `export const TABLE_JS = ${JSON.stringify(read('../src/runtime/table.js'))};`,
        `export const TABLE_CSS = ${JSON.stringify(read('../src/themes/table.css'))};`,
        `export const DIFF_CSS = ${JSON.stringify(read('../src/themes/diff.css'))};`,
        `export const DELTA_CSS = ${JSON.stringify(read('../src/themes/delta.css'))};`,
        `export const RTL_CSS = ${JSON.stringify(read('../src/themes/rtl.css'))};`,
        `export const CHART_CSS = ${JSON.stringify(read('../src/themes/chart.css'))};`,
        `export const SUBTITLE_CSS = ${JSON.stringify(read('../src/themes/subtitle.css'))};`,
        `export const IMAGE_LIGHTBOX_CSS = ${JSON.stringify(read('../src/themes/image-lightbox.css'))};`,
        `export const MATH_CSS = ${JSON.stringify(composeMathCss(read('../src/themes/math.css')))};`,
        `export const FONT_CSS = ${JSON.stringify(Object.fromEntries(FONT_NAMES.map((name) => [name, composeFontCss(name)])))};`,
        `export const DELTA_JS = ${JSON.stringify(read('../src/runtime/delta.js'))};`,
        `export const IMAGE_LIGHTBOX_JS = ${JSON.stringify(read('../src/runtime/image-lightbox.js'))};`,
        `export const STEPS_CSS = ${JSON.stringify(read('../src/themes/steps.css'))};`,
        `export const STEPS_JS = ${JSON.stringify(read('../src/runtime/steps.js'))};`,
        `export const EXPLORER_CSS = ${JSON.stringify(read('../src/themes/explorer.css'))};`,
        `export const EXPLORER_JS = ${JSON.stringify(composeExplorer((file) => read(`../src/runtime/${file}`)))};`,
        `export const UPDATE_CSS = ${JSON.stringify(read('../src/themes/update.css'))};`,
        `export const UPDATE_JS = ${JSON.stringify(read('../src/runtime/update.js'))};`,
        `export const LIVE_JS = ${JSON.stringify(read('../src/runtime/live.js'))};`,
        `export const CLOSE_AFTER_CSS = ${JSON.stringify(read('../src/themes/close-after-reply.css'))};`,
        `export const CLOSE_AFTER_JS = ${JSON.stringify(read('../src/runtime/close-after-reply.js'))};`,
        `export const VIDEO_CSS = ${JSON.stringify(read('../src/themes/video.css'))};`,
        `export const VIDEO_JS = ${JSON.stringify(read('../src/runtime/video.js'))};`,
        `export const VIDEO_EXPORT_JS = ${JSON.stringify(read('../src/runtime/video-export.js'))};`,
        `export const VIDEO_MUX_JS = ${JSON.stringify(`${unexport(read('../src/video/webm.js'))}\nwindow.__amvWebm = { WebmWriter };\n`)};`,
      ].join('\n'),
    }));
  },
};
