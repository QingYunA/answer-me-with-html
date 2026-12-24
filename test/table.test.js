import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { md } from '../src/markdown.js';
import { renderDoc } from '../src/render.js';
import { TABLE_CSS, TABLE_JS } from '../src/assets.js';

const TABLE = '| Project | Stars | Updated |\n| --- | ---: | --- |\n| alpha | 12000 | 2025-09-30 |\n| beta | 900 | 2026-10-20 |';
const draft = (attrs) => `---\nlang: en\n---\n## A Projects\n${TABLE}${attrs ? `\n{table ${attrs}}` : ''}\n`;

test('table: without an attribute the Markdown and page output keep their original shape', () => {
  const source = '| Name | N |\n| --- | ---: |\n| alpha | 900 |\n';
  assert.equal(md(source), '<div class="am-table-wrap"><table>\n<thead>\n<tr>\n<th>Name</th>\n<th align="right">N</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>alpha</td>\n<td align="right">900</td>\n</tr>\n</tbody></table></div>\n');
  const { html } = renderDoc(draft());
  assert.ok(html.includes('<div class="am-table-wrap"><table>'));
  assert.ok(!html.includes('data-am-table'));
  assert.ok(!html.includes(TABLE_JS));
  assert.ok(!html.includes(TABLE_CSS));
});

test('table: sort, filter and their combination opt in separately', () => {
  const sort = renderDoc(draft('sort')).html;
  assert.match(sort, /<table data-am-table="sort">/);
  assert.doesNotMatch(sort, /<div class="am-table-controls"/);
  const filter = renderDoc(draft('filter')).html;
  assert.match(filter, /<table data-am-table="filter">/);
  assert.match(filter, /<div class="am-table-controls" hidden>/);
  const both = renderDoc(draft('sort filter')).html;
  assert.match(both, /<div class="am-table-controls" hidden>.*<div class="am-table-wrap"><table data-am-table="sort filter">/);
  assert.ok(both.includes(TABLE_JS));
  assert.ok(both.includes(TABLE_CSS));
});

test('table: the attribute line is not a row, also when a blank line separates it', () => {
  for (const source of [draft('sort filter'), draft('sort filter').replace('\n{table', '\n\n{table')]) {
    const { html } = renderDoc(source);
    assert.match(html, /<table data-am-table="sort filter">/);
    assert.doesNotMatch(html, /<td[^>]*>\{table/);
    assert.equal((html.match(/<tbody><tr>/g) ?? []).length, 1);
    assert.equal((html.match(/<tr>/g) ?? []).length, 3);
  }
});

test('table: look-alike lines elsewhere stay text, and extra options ride along with a recognized flag', () => {
  const ordinary = md('{table sort}\n\n```\n{table filter}\n```\n');
  assert.match(ordinary, /<p>\{table sort\}<\/p>/);
  assert.match(ordinary, /\{table filter\}/);
  const future = renderDoc(draft('sort align="top"')).html;
  assert.match(future, /<table data-am-table="sort">/);
  assert.doesNotMatch(future, /<td[^>]*>\{table/);
});

test('table: unrecognized options stay visible and warn instead of vanishing', () => {
  for (const attrs of ['sortt', 'sort=true', 'width="1,2,1"']) {
    const { html, stats } = renderDoc(`${draft(attrs)}\n`);
    assert.doesNotMatch(html, /<table data-am-table=/);
    assert.match(html, /<td[^>]*>\{table /);
    assert.deepEqual(stats.htmlWarnings, [{ line: 9, message: 'unrecognized table option; use {table sort}, {table filter}, {table widths="1,3,1"} or a combination such as {table sort filter}' }]);

    const paragraph = renderDoc(draft(attrs).replace('\n{table', '\n\n{table'));
    assert.match(paragraph.html, /<p>\{table /);
    assert.equal(paragraph.stats.htmlWarnings.length, 1);
  }
});

test('table: an option-like row is consumed only when every extra cell exists and is empty', () => {
  const oneColumn = renderDoc('## A\n| Value |\n| --- |\n| {table sort} |\n');
  assert.doesNotMatch(oneColumn.html, /<table data-am-table=/);
  assert.match(oneColumn.html, /<td>\{table sort\}<\/td>/);
  assert.deepEqual(oneColumn.stats.htmlWarnings, []);

  const occupied = renderDoc('## A\n| Value | Note |\n| --- | --- |\n| {table sort} | keep |\n');
  assert.doesNotMatch(occupied.html, /<table data-am-table=/);
  assert.match(occupied.html, /<td>\{table sort\}<\/td>/);
});

test('table: options apply to a table produced by re-lexing an HTML block', () => {
  const { html } = renderDoc('## A\n<script>\n| Value | Note |\n| ---: | --- |\n| 2 | two |\n{table sort}\n');
  assert.match(html, /<table data-am-table="sort">/);
  assert.doesNotMatch(html, /<td[^>]*>\{table/);
});

test('table: the no-JavaScript baseline has every row and no sort buttons or visible filter', () => {
  const { html } = renderDoc(draft('sort filter'));
  assert.match(html, /<div class="am-table-controls" hidden>/);
  assert.doesNotMatch(html, /<button class="am-table-sort"/);
  assert.ok(html.indexOf('alpha') < html.indexOf('beta'));
  assert.match(html, /<td align="right">12000<\/td>/);
  assert.match(html, /<td align="right">900<\/td>/);
});

test('table: print hides the filter and sort indicators, and export hides the same controls', async () => {
  assert.match(TABLE_CSS, /@media print\s*\{[^]*\.am-table-controls \{ display: none !important; \}/);
  assert.match(TABLE_CSS, /@media print\s*\{[^]*\.am-table-sort::after \{ content: none !important; \}/);
  const exporter = await import('../src/export.js');
  assert.ok(exporter, 'the export module loads');
  const source = await import('node:fs').then(({ readFileSync }) => readFileSync(new URL('../src/export.js', import.meta.url), 'utf8'));
  assert.match(source, /CHROME_CSS = `[^]*\.am-table-controls/);
  assert.match(source, /\.am-table-sort::after \{ content: none !important; \}/);
});

test('table: filter labels follow the page language', () => {
  const zh = renderDoc(draft('filter').replace('lang: en', 'lang: zh')).html;
  assert.match(zh, /aria-label="筛选表格"/);
  const fallback = renderDoc(draft('filter').replace('lang: en', 'lang: fr')).html;
  assert.match(fallback, /aria-label="Filter table"/);
});

test('table: the opted-in runtime is covered by the exact CSP script hash', () => {
  const { html } = renderDoc(draft('sort filter'));
  const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)[1];
  const scriptSource = policy.split('; ').find((part) => part.startsWith('script-src '));
  assert.doesNotMatch(scriptSource, /unsafe-inline|unsafe-eval/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  assert.equal(scripts.length, 1);
  assert.ok(scripts[0].includes(TABLE_JS));
  const hash = createHash('sha256').update(scripts[0], 'utf8').digest('base64');
  assert.ok(policy.includes(`'sha256-${hash}'`));
});

test('table: widths give each column its share of the table as a <col> percentage', () => {
  const weights = renderDoc(draft('widths="1,2,1"')).html;
  assert.match(weights, /<div class="am-table-wrap"><table data-am-widths style="--am-table-min: 384">\n<colgroup><col style="width: 25%"><col style="width: 50%"><col style="width: 25%"><\/colgroup>\n<thead>/);
  assert.doesNotMatch(weights, /data-am-table=/);
  assert.doesNotMatch(weights, /<td[^>]*>\{table/);
  assert.ok(!weights.includes(TABLE_JS), 'widths alone are plain layout and need no table script');

  const percent = renderDoc(draft('widths="20%, 60%, 20%"')).html;
  assert.match(percent, /<colgroup><col style="width: 20%"><col style="width: 60%"><col style="width: 20%"><\/colgroup>/);
  const thirds = md('| A | B | C |\n| --- | --- | --- |\n| a | b | c |\n{table widths="1,1,1"}\n');
  assert.match(thirds, /<col style="width: 33.33%"><col style="width: 33.33%"><col style="width: 33.33%">/);
});

test('table: widths set a minimum table width that keeps the narrowest column at 96px', () => {
  assert.match(renderDoc(draft('widths="1,3,1"')).html, /<table data-am-widths style="--am-table-min: 480">/);
  assert.match(renderDoc(draft('widths="10%, 45%, 45%"')).html, /<table data-am-widths style="--am-table-min: 960">/);
  assert.match(md('| A | B | C |\n| --- | --- | --- |\n| a | b | c |\n{table widths="1,1,1"}\n'), /--am-table-min: 289"/);
});

test('table: an author attribute named columnWidths renders like a plain {table sort}', () => {
  for (const source of [draft('sort columnWidths="1,2,1"'), draft('sort columnWidths="1,2,1"').replace('\n{table', '\n\n{table')]) {
    const { html, stats } = renderDoc(source);
    assert.match(html, /<table data-am-table="sort">\n<thead>/);
    assert.doesNotMatch(html, /<table[^>]*data-am-widths|<colgroup>/);
    assert.deepEqual(stats.htmlWarnings, []);
  }
});

test('table: widths combine with sort and filter, also on a separate line', () => {
  for (const source of [draft('sort filter widths="1,3,1"'), draft('widths="1,3,1" sort filter').replace('\n{table', '\n\n{table')]) {
    const { html, stats } = renderDoc(source);
    assert.match(html, /<div class="am-table-controls" hidden>.*<div class="am-table-wrap"><table data-am-table="sort filter" data-am-widths style="--am-table-min: 480">\n<colgroup><col style="width: 20%"><col style="width: 60%"><col style="width: 20%"><\/colgroup>/);
    assert.ok(html.includes(TABLE_JS));
    assert.deepEqual(stats.htmlWarnings, []);
  }
});

test('table: bad widths warn with the draft line and leave the table at the browser widths', () => {
  const cases = [
    ['widths="1,2"', 'table widths has 2 values but the table has 3 columns; the widths are ignored'],
    ['widths="1,2,1,1"', 'table widths has 4 values but the table has 3 columns; the widths are ignored'],
    ['widths="1,wide,1"', 'table widths must be positive numbers or percentages separated by commas, such as {table widths="1,3,1"}; the widths are ignored'],
    ['widths="1,0,1"', 'table widths must be positive numbers or percentages separated by commas, such as {table widths="1,3,1"}; the widths are ignored'],
    ['widths', 'table widths must be positive numbers or percentages separated by commas, such as {table widths="1,3,1"}; the widths are ignored'],
  ];
  for (const [attrs, message] of cases) {
    const { html, stats } = renderDoc(draft(attrs));
    assert.match(html, /<div class="am-table-wrap"><table>\n<thead>/, attrs);
    assert.doesNotMatch(html, /<colgroup>|<table[^>]*data-am-widths/, attrs);
    assert.doesNotMatch(html, /<td[^>]*>\{table/, attrs);
    assert.deepEqual(stats.htmlWarnings, [{ line: 9, message }], attrs);
  }
  const sorted = renderDoc(draft('sort widths="1,2"'));
  assert.match(sorted.html, /<table data-am-table="sort">\n<thead>/);
  assert.equal(sorted.stats.htmlWarnings.length, 1);
});

test('table: a video scene keeps the widths and leaves out the interactive controls', () => {
  const scene = md('| A | B |\n| --- | --- |\n| a | b |\n{table sort filter widths="3,1"}\n', { interactive: false });
  assert.match(scene, /<div class="am-table-wrap"><table data-am-widths style="--am-table-min: 384">\n<colgroup><col style="width: 75%"><col style="width: 25%"><\/colgroup>/);
  assert.doesNotMatch(scene, /data-am-table=|am-table-controls/);
});

test('table: widths use a fixed layout that scrolls below a readable column width and fits the page in print', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/themes/base.css', import.meta.url), 'utf8');
  assert.match(css, /\.am-table-wrap > table\[data-am-widths\] \{ table-layout: fixed; min-width: calc\(var\(--am-table-min, 96\) \* 1px \* var\(--am-scale, 1\)\); \}/);
  assert.match(css, /@media print \{[^}]*(?:\{[^}]*\}[^}]*)*\.am-table-wrap > table\[data-am-widths\] \{ min-width: 0; \}/);
  const layout = readFileSync(new URL('../src/runtime/layout-dom.js', import.meta.url), 'utf8');
  assert.match(layout, /querySelectorAll\('\.am-table-wrap > table:not\(\[data-am-widths\]\)'\)\];/);
  assert.match(layout, /tableFloors = \[\.\.\.el\.querySelectorAll\('\.am-table-wrap > table:not\(\[data-am-widths\]\)'\)\]/);
});
