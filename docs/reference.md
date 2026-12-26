# Reference

[简体中文](reference.zh-CN.md)

## Draft format

````markdown
---
template: sheet        # sheet = grid of panels (default), doc = one column with an outline rail, explorer = interactive architecture viewer (see Explorer pages)
theme: auto            # auto (default) picks paper for long text, blueprint for diagrams; or blueprint, shadcn, paper, your own theme
title: Page title
subtitle: One line
file: tcp-handshake    # the file name, when the title has few or no ASCII letters (see Output)
cols: 3                # columns for sheet (a whole number)
outline: right         # doc with 3 or more sections: the side of the outline rail, left or right (default right)
source: RFC 9293       # any other field shows under the title, unless its value is a hex color with a letter (#1d4ed8): a draft picks colors with theme:
---
A sentence or two with the main point.

## A Panel title {span=2 meta="small text, top right"}
Plain Markdown: paragraphs, lists, tables.

```flow LR
A -> B: label
```
````

- Every `## ` heading is a panel. The ID is optional and added for you: A to Z for the first 26 panels, then `P27`, `P28` and so on. An ID you write yourself must be unique, and it is the same ID the automatic series would give: `## P27 Title` declares `P27`, and a later automatic panel cannot also be `P27`.
- `span=2` makes a panel two columns wide, `rows=2` makes it two rows tall, and `bare` removes its title bar. `span` and `rows` are whole numbers; a fraction such as `span=2.5` is an error. `span` is a hint: the page sizes each panel to its content, so wide tables and diagrams need no `span`. Write `span` only for a panel that must stand out. `rows` applies only to the plain grid (without JavaScript, in print and on narrow screens); the justified layout in a browser ignores it.
- A component can also be written as a `:::name args` … `:::` block, as in VitePress and Docusaurus. It reads exactly like the fenced block, for a component name only; `:::note` and a bare `:::` stay text (`am render` warns about a `:::name` block whose name is not a component), and the block ends at a line of at least as many colons.
- Put `{table sort}` immediately after a Markdown table to let the reader click a header to sort, clicking again to reverse the order. Right-aligned columns and columns whose cells are all numbers or valid ISO dates sort by value; other columns sort as text. Numbers may use commas as thousands separators and a `$` prefix or `%` suffix, as in `1,200`, `$900` and `12%`. In a value column, parseable values sort before other text, numbers sort by value (including integers larger than 2^53), and ties keep their original order; impossible dates such as `2024-02-31` sort as text. `{table filter}` adds a case-insensitive text filter over every cell, and `{table sort filter}` enables both. The controls work from the keyboard, are hidden in print and PNG/PDF export, and do not appear without JavaScript; the full table still renders without JavaScript. Tables without the attribute stay static.
- When no component fits, use a ```` ```html ```` or ```` ```svg ```` block to embed raw markup. The page carries a Content-Security-Policy, so a script or an inline event handler in the block does not run and nothing loads from the network. A `<script>` in an `html` or `svg` block also makes `am render` warn with its draft line.
- When an edge of a `flow` diagram would run through another node or through the label of another edge, `am render` warns with the draft line and a fix (usually the other direction, such as ```` ```flow TB ````, or a split diagram); the page is still written.
- A `flow` node can take a subtitle, a smaller second line: `Storefront | web app`. The separator is a space, a bar and a space; the text before it is the name, and later lines, `group` and `steps` use the name alone. A later mention may leave the subtitle out; a second, different subtitle for the same node is a warning with the draft line, and the first stays. Write `\|` for a literal bar. `A <-> B` draws one edge with an arrowhead at each end; it takes a label, change markers, chains and fan-out like `->`, and the layout treats it as `A -> B`.
- A placeholder such as `<host>` is shown as text. Inside a sentence only text-level tags stay (`b`, `kbd`, `sup`, `a`, `span`, `br`, `img` ...), and tags that break the page (`script`, `style`, `iframe` ...) are shown as text too. Put raw markup in an `html` or `svg` block and code in backticks. The render lists every tag it changed.
- A `doc` page with 3 or more panels gets an outline rail: one short tick per section beside the body, on the side `outline:` names (`left` or `right`, default `right`; on a right-to-left page the sides mirror). Hover or focus a tick to see its title; dwell on the rail, or click or tap it, to open the full list; the current section is marked as you scroll. Arrow keys move through the list and Esc closes it. Without JavaScript the list still opens and the links still jump. Print hides the rail.

Full syntax for a component: `am help <component>`.

## Class diagrams and interface contracts

Use `class` for code structure, `er` for database entities, and `api` for HTTP / RPC contracts. A complete example is [contracts.en.md](../examples/contracts.en.md).

````markdown
```class LR
abstract Entity
  +id: string
class User
  -email: string
  +save(): void
interface Store
  +find(id: string): User
User --|> Entity
User ..> Store: uses
```
````

- Declare `class`, `interface`, `abstract` or `enum` at column 0; a bare name means `class`. Prefix a name with `*` to highlight it.
- Indent attributes and methods. Visibility, types and signatures are shown as written. A method starts with `name(` after its optional visibility sign; parentheses in a property type stay in the attributes compartment.
- Relationships: `--|>` inheritance, `..|>` realization, `*--` composition, `o--` aggregation, `-->` association, `..>` dependency, `--` plain association. Arrowheads are at the right end; diamonds are at the left end. Add `: label` if needed.
- Declare both ends of every relationship. Self-links and parallel links work. Directions are `TB` (default), `LR`, `BT` and `RL`.

````markdown
```api
GET /users/{id}
path
  id string required | User ID
query
  include string optional
response 200 User
  email string required
response 404 Error
  message string required
```

```api
RPC users.UserService/GetUser
request GetUserRequest
  id string required
response OK User
  email string \| null optional
response NOT_FOUND
```
````

- One `api` block can group the HTTP/RPC endpoints changed by one requirement; declare each at column 0. HTTP uses an uppercase method and a `/path`; RPC uses `RPC` and the service/method name.
- Sections are `path`, `query`, `headers`, `request [Type]` and `response STATUS [Type]`. RPC uses `request` and `response`. HTTP response codes are 100-599; RPC supports named statuses. A response with no fields can describe an empty body.
- Indent fields as `name type [required|optional] | description`. Types, nested field paths and descriptions are plain text. The Requirement column shows explicit Required or Optional labels. An unspecified value shows a dash when the column is present; tables with no explicit requirements omit the column.
- Escape a literal type pipe as `\|`: write `email string \| null optional | Contact` for the union type `string | null`. The first unescaped `|` starts the description.
- Labels follow the page language. Class diagrams use the existing theme tokens, scaling and diagram viewer; contract fields use semantic tables. Both render offline.
- These blocks display definitions. They do not send requests or import OpenAPI / protobuf files. Class diagrams do not interpret `+` / `-` visibility signs as change markers.

To show a coordinated API change, mark endpoints, sections or indented fields with `+`, `-` or `~` followed by a space:

````markdown
```api
~ GET /users/{id}
response 200 User
  id string required
  - email string optional
  + email string required
~ RPC users.UserService/GetUser
response OK User
  - email string optional
  + email string required
+ POST /users/batch
request BatchRequest
  ids string[] required
- GET /v1/users/{id}
response 200 User
```
````

One **Before / Changes / After** switch controls all endpoints in the block. Before hides added endpoints, sections and fields; After hides removed ones. Unchanged items stay in both views. Hidden HTML items take no space. The children of an added or removed item inherit its marker; contradictory markers are errors. `~` marks only its item, not its children. Counts include inherited markers. For exact before/after values, write `-` for the old definition and `+` for its replacement; `~` alone has no old value to reconstruct. This includes a change of path, type, requiredness or response status.

Full syntax: `am help class`, `am help er`, `am help api`.

## Answer on the page

Every page has a **Reply** button. The reader comments on any panel (the speech-bubble button in its title bar) and copies one Markdown reply back to the agent. Answers and comments survive a reload. Once the reader answers, comments or remarks, a bar at the bottom of the page shows the counts and copies the reply in one click; the Reply sheet shows the reply drawn, with the copied Markdown under a fold.

The toolbar also has an **Export** button that opens a small menu. **Copy as image** draws the whole page into a PNG and puts it on the clipboard; **Download PNG** saves the same PNG, named after the page title; **Save as PDF** opens the browser's print dialog (the toolbar and the menu do not print). Chromium (including Chromium embedded in an app: Electron, WebView2) and Firefox can draw the page; in Safari and other browsers the two image items stay available but say the result is not guaranteed. An item that cannot work says why on its own line in the menu: Copy as image needs a secure context (a local file, `localhost` or HTTPS), the Clipboard API and a preview that allows clipboard writes, while Download PNG and Save as PDF do not need the clipboard. A refused copy reports a failure and does not download anything. From a terminal, `am export --png` and `am export --pdf` do the same jobs.

The **Remark** button turns on block marking. While it is on, the reader clicks a paragraph, list item, quote, code block, table or $$ formula block, picks a kind (suggestion, keep, question or concern) and may add a note. The mark shows on the block, survives a reload, and comes back in the reply under Remarks with the start of the block quoted. A page title or panel title takes no mark; use the panel comment for it.

While remark mode is on, `Tab` also reaches every block, and `Enter` or `Space` opens its popover. The popover works from the keyboard. Its tags are numbered: `1`–`4` pick one and move the focus to the note (inside the note, digits are text). Until a tag is picked, Save stays off and the popover says so. `Ctrl` / `⌘` + `Enter` saves. Closing the popover without Save (`Esc` or a click outside) keeps its tag and note as a draft for that block until the page reloads; **Clear all remarks** drops drafts too.

For a decision the reader must make, write an `ask` block in the panel it changes:

````markdown
```ask
Which cache do we use?
* Redis | keeps data after a restart
- Memcached | simpler, no disk
```
````

- The first line is the question. Each option starts with `*` (the suggestion, shown with a tag; every option starts unselected) or `-`. Write 2 to 6 options.
- One choice needs exactly one `*`. `ask multi` lets the reader pick several; `*` marks the options you suggest; they start unselected too.
- An option may carry one preview: indent a `:::` block under it. The block takes any component except `steps`, plus `html` and `svg`; add it only when a picture helps. `ask cards` lays the options out in a grid, so each preview becomes a card canvas.
- The reply says for each decision whether the reader changed it, confirmed the suggestion, or did not answer it. Comment text and remark notes come back quoted with `>`.

Full syntax: `am help ask`.

## Code blocks

Quote code that exists in the project instead of typing it:

````markdown
```ts src=server/routes.ts lines=18-30 hl=22
```
````

- Any fence whose language is not a component is a code block, with a header and a Copy button.
- `src=` reads the file and `lines=18-30` picks the lines, numbered as in the file. Leave the block empty. The path is read from the current folder, and only files inside it are quoted.
- `hl=22` or `hl=20-22,25` highlights lines. For code you type, `title="limits.ts · sketch"` names it and `start=38` numbers it from line 38.
- A block longer than 40 lines gets a warning; more than 200 lines is an error. Files that hold keys by convention (`.env`, `*.pem`, `id_rsa`, `.ssh/`, `.git/` …) and files with anything that looks like a key or a token are refused. The rules follow html-plan's.
- The render lists every file it embedded. The page keeps the path; `am patch` reads the file again, or keeps the page's copy when the file has moved.
- An inline code span in the text that is only a path and a line, such as `` `src/cli.js:42` `` or `` `src/cli.js:18-30` ``, cites the file. This holds in the text, tables, callouts, `tree` labels and notes, `timeline` titles and notes, `kv` values and `ask` questions and options; diagram text (`flow`, `sequence`, `state` …) shows backticks as they are and is not checked. The render checks it against the same folder and prints a `refs` warning with the draft line (`L12 [ref] ...`) when the file is missing, the lines go past its end, or the range runs backwards. A page with these warnings does not open, the same as with code warnings. A missing path is a warning only when its first folder exists in the current folder (`src/clii.js:4` when `src/` exists); a path of another project (`other-repo/x.py:3`), a file outside the current folder, a secret file, `localhost:3000`, URLs, absolute paths and spans in code blocks are not checked.

To show a change, paste a unified diff in a `diff` fence and the CLI draws it:

````markdown
```diff file=src/code.js
@@ -60,3 +60,3 @@
 export function parseCodeArgs(args) {
-  const attrs = parseAttrs(args);
+  const attrs = parseAttrs(args, { diff: true });
   const opts = {};
```
````

- Lines starting with `+` are added (green), `-` removed (red), a space is context. `@@ -60,3 +60,3 @@` starts a hunk: it shows as a thin row and sets the line numbers, in two gutters (old and new). Without `@@`, `start=N` numbers from N; with neither, the block has no numbers.
- `file=` names the file in the header, and the language label comes from its extension. A `+++ b/path` line names it when `file=` is missing. The header also shows a stat such as `+1 −1`. Copy copies the diff as written.
- When a `-` line and a `+` line differ in a few words, the changed words are marked: removed words struck through, added words highlighted. Each `-` line pairs with the first unpaired `+` line of the run after it that shares at least half of its text. A pair of very long lines, or a pair in a block with many long lines, is not compared and stays whole. Long lines wrap.
- `hl=` uses new-side numbers. `diff --git`, `---`, `+++` and `\ No newline at end of file` lines are accepted and not drawn.
- A line that does not start with `+`, `-`, a space or `@@` is an error, and so is a cut (`...`): split the diff into two hunks. A hunk whose counts do not match its `@@` header is a warning. `src=` is not supported with `diff`: paste the diff. The limits are the same as for other code blocks.

To link a diagram and a code block, put both in one panel with a `steps` block:

````markdown
```js start=1
const request = receive(input);
const user = authenticate(request);
const result = await service.run(user);
respond(result);
```

```flow LR
Gateway -> Auth -> Service
```

```steps
Gateway 1: The request comes in.
Auth 2: The user is checked.
Service 3-4: The service runs, then the answer goes back.
```
````

- Each step is `<item> <line or range>: <note>`. The item is the text of a `flow` node, a `state` or a `tree` entry, written as the diagram writes it. The lines are the last number or range before the first colon. The first colon ends the item, so an item cannot contain a colon: to link a `tree` entry such as `Part 1: Writing rules`, rename the entry in the diagram so it has no colon.
- Line numbers are the ones the code block shows: the file's own with `src=` and `lines=`, else from `start=`, else from 1. A linked code block always shows its numbers.
- On the page, a click on an item (or Enter or Space on it) boxes its lines, shows the note above them and marks the item and its edges. A click on a line number picks the step that covers it; a click on the code text does nothing. The bar above the pair has Previous and Next, says "Step 2 of 3" and shows a short hint; the note above the boxed lines starts with the step number and item. The arrow keys move and Esc clears.
- The pair sits side by side from about 720px of block width, in the order you wrote the two blocks. Below that width, or when the diagram is too wide to fit beside the code, it stacks, the diagram first. Long lines wrap, so the code never scrolls sideways.
- In print, a PNG or PDF, and with no script, there is no bar and no box. Every step is numbered on its item and beside its first line, and a numbered list of the steps follows the pair.
- Leave the diagram out and the block is a walkthrough of the code: the items are names for the steps.
- A panel with a diagram and no code block is in explain mode, below.
- `am render` reports, with the draft line: an item that is not in the diagram or that matches more than one, the same item in two steps, an item that ends with `-` or that holds a colon in the diagram, a range outside the code or two ranges that overlap, a panel with neither a code block nor a diagram or with more than one code block or diagram, a second `steps` block, a `steps` block inside an `ask` option, a `diff` block, and a diagram type that is not linked yet (v1 links `flow`, `state` and `tree`).

To walk a reader through a diagram with no code, leave the code block out and write each step as `<item>: <explanation>`:

````markdown
```flow LR
Order -> Pay -> Ship
```

```steps
Order: The customer places the order.
Pay: The payment is taken.
Ship: The warehouse sends the parcel.
```
````

- The item is everything before the first colon, written as the diagram writes it, with no line numbers: an item may end in a number (`Step 2: ...`). The explanation is inline Markdown and may be empty.
- The pair is the diagram and a numbered list of the steps, each with a bold `n. item` lead and its explanation, in the order you wrote the diagram and the `steps` block. It sits side by side from about 720px of block width. Below that width, or when the diagram is too wide to fit beside the list, it stacks, the diagram first.
- On the page the list stays visible. A click on a diagram item or a list entry (or Enter or Space on either) lights the item and its edges and marks the entry as current; Previous, Next and the arrow keys move, Esc clears. There is no note bar, because the list carries the explanation.
- In print, a PNG or PDF, and with no script, every step is numbered on its item and the numbered list sits beside or under the diagram. There is no bar.
- Errors are the diagram errors above. A step written with lines (`Item 3-4: ...`) is read as the item `Item 3-4`, so it reports that it is not an item of the diagram and says that a step has no line numbers. A panel with neither a code block nor a diagram is an error.

Full syntax: `am help code`, `am help steps`.

## Images

For something a diagram cannot show, such as a real screen, use an image that already exists as a file:

```markdown
![The three viewing modes of the game](/absolute/path/to/screenshot.png)
```

- Put the image alone on its line. The alt text becomes its caption, so write what the picture shows. The writing check reads it.
- Use the absolute path. A relative path is read from the draft file's folder, or from the current folder when the draft comes from stdin. A space in the path is fine.
- PNG, JPG, GIF, WebP, AVIF and SVG files up to 5 MB. The file is embedded in the page, so the page stays one file that opens offline. A wide image scales down to its panel. Click an image, or focus it and press Enter / Space, to open it at full size. Esc or a click closes it. An image inside a link follows the link instead.
- Remote images do not load: the page blocks every remote request, so an `http(s)` or `//` URL shows nothing, and the render warns about it. Save the image and use its local path. `data:` URIs work.
- The page keeps the path of each image. `am patch` embeds the image again from the file, or from the page when the file has moved.
- The tool does not generate images.

Full syntax: `am help image`.

## Math

For a formula in the text, write LaTeX between dollar signs:

```markdown
The weight of a vertex is $w(v)=\prod_{u\prec v}N_u^{-1}$.

$$
\widehat g=\sum_{i=1}^{n} w_i\widehat A_i\nabla_\theta\log\pi_\theta(a_i\mid s_i)
$$
```

- `$…$` is an inline formula. A block is a line with only `$$`, the TeX on the lines after it, and a line with only `$$`; one line `$$ E = mc^2 $$` also works. A block has no blank line inside it.
- [Temml](https://temml.org) typeset the TeX when the page is made and writes MathML, so the page needs no script and no network. A page with math carries a small math font (about 9 KB) and its styles; a page without math is unchanged. The formula takes the colour of the text, so every theme and mode works.
- A formula stays left to right on a right-to-left page.
- A display formula that is wider than its panel scrolls inside the panel. An inline formula wraps after a relation or an operator (`=`, `+`) in Chrome and Firefox; Safari does not wrap it. Put a long formula in a `$$` block.
- A dollar sign that is not a formula stays text. The opening `$` has a non-space after it. The closing `$` has a non-space before it and no digit after it, so `$5 and $10` and `$5-$10` stay text. A closing `$` with a letter (A-Z, a-z) or `_` after it does not close either, so `$PATH:$HOME` stays text; write `$n$-th`, not `$n$th`. Write `\$` for a dollar sign. An inline formula is on one line.
- Math works in the text of paragraphs, lists, tables, quotes, headings, callouts, `kv`, `ask`, `timeline` and `tree`. Code spans, code blocks, diagrams (`flow`, `er`, `sequence` and the others) and `am video` take no math. In a table cell write `\vert x \vert`, not `|x|`.
- If Temml cannot read the TeX, the page is still written. The formula shows as raw TeX in red and monospace (the message is in its tooltip), and the render prints a warning with the draft line, like `L12 [math] $\foo$ is shown as raw TeX: ...`. A page with a math warning does not open; fix the TeX and render again with `--replace`.
- `\ref`, `\eqref` and `\label` need a script that the page does not have. They give a warning and show nothing. `\tag{1}` works in a `$$` block.
- A Remark or a Reply quotes a formula as the TeX you wrote, with its `$` or `$$`: `Energy $E = mc^2$ holds`.
- The writing check skips the TeX.

Syntax in the CLI: `am help format`.

## Charts

For numbers that you compare, write a `chart` block. It draws bars, a line or a pie from a table, so you do not write an `svg` block by hand:

````markdown
```chart bar unit=ms
       | p50 | p95
* Redis     | 12  | 40
Memcached   | 9   | 31
Postgres    | 28  | 95
```
````

- The type follows `chart`: `bar` draws vertical bars, `bar horizontal` draws horizontal bars, `line` draws a line for each series and `pie` draws a donut. Each line is a label and one number for each series, with `|` between the cells.
- A first line whose values are not numbers names the series. Its label cell may be empty. A row with more than one number needs this line, so the reader can tell what each color is. Without it every row has one number: one series and no legend. `bar` and `line` take 1 to 6 series. A `bar` takes up to 24 rows and a `line` up to 60 points.
- A number is plain: an optional `+` or `-`, digits and an optional decimal point. On `bar` and `line` a negative value draws below the zero line. A bar axis always starts at 0, it is never broken, and it ends on the first round tick at or above the largest value. A line axis covers the data with round ticks and may start above 0, because a line shows position, not length; it starts at 0 when the smallest value is a third of the largest or less, and when values reach or cross 0.
- `unit=` is added to the axis and to the value labels as it is: `unit=%` gives `40%`, `unit=ms` gives `40ms`, and `unit=" ms"` gives `40 ms`. The panel title is the chart title, so there is no `title=`.
- `*` before a label highlights the row. On `bar` with one series its bar uses the accent color, and with several series it keeps its series colors. The other bars turn gray. On `line` the points of the row are larger and show their values, and a thin dashed guide line marks its position; the lines keep their colors and nothing turns gray. With several series the values of the row stand in a column beside the guide, each in its series color. On `pie` the slice keeps its color and the other slices turn gray.
- A chart with more than one series has a legend. Up to 12 bars carry their value. A long label in a vertical chart is slanted before it is shortened.
- `line`: each row is a position on the horizontal axis, the first row on the left. With one series and up to 12 points every point shows its value; with more, only the highlighted row does. With many points the labels on the axis are thinned to every second, third or later one, so they do not overlap.
- `pie`: one number on each row, so a first line may give one series name and no more. Values are 0 or more and at least one is above 0. Write up to 6 slices, one for each series color. The slices start at 12 o'clock and go clockwise in the order written. A list beside the donut shows each slice's color, label, value and percentage. The percentage is a whole number, with one decimal when a slice is so small that it would show 0%. The total is in the middle. With `unit=%` the values are the shares already, so the list shows the label and the value only, the table has no share column and the middle is empty.
- Under the chart, a collapsed table holds every number. A `pie` table also has a share column. A screen reader can read it and a reader can copy from it. Its labels follow the page language.
- A right-to-left page mirrors the chart: the first row is on the right, horizontal bars grow to the left, and a pie goes counterclockwise with its list on the left. Numbers stay left to right.
- The series colors are theme tokens (`--series-1` to `--series-6`, see [Diagram tokens](#diagram-tokens)). A page without a chart does not carry the chart styles.
- In an `am video` scene, a chart steps row by row, like `limits`: a `line` adds one point of each series, a `pie` adds one slice.
- A line that has the wrong number of cells, a value that is not a number, a negative or all-zero pie, and a table over the limits are errors with the line number and a correct example.

Full syntax: `am help chart`.

## Explorer pages

For a system with many parts, write `template: explorer`. The page is an interactive architecture viewer: a diagram of the current level fills the canvas, a sidebar holds the details, and the reader selects a node, plays through the steps, or opens the level below it. A complete example is [explorer.md](../examples/explorer.md).

Choose it for a system with an overview and at least one level below it, or for a diagram whose parts each need more than one line of explanation. A short answer, or one diagram with one line per part, stays a `sheet` or `doc` page with a `steps` block.

````markdown
---
template: explorer
title: Checkout service
subtitle: How an order goes from the cart to a parcel
---
Every order in the web shop goes through the checkout service. Select a node to see what it does.

## A Order path

```flow LR
(Shopper) -> Storefront | web app -> *Checkout API | order rules
Checkout API <-> Payments | cards and wallets
Checkout API -> Fulfilment | pick, pack, ship
Checkout API --> [(Orders DB)]: write
group Edge: Shopper, Storefront
group Core: Checkout API, Payments, Orders DB
```

```steps
Storefront: The shopper fills the cart and presses Pay.
Checkout API: Checks the stock, prices the order, and asks for the payment.
Payments: Authorizes the card and returns a payment ID.
Fulfilment: Picks, packs, and ships the parcel.
```

### Checkout API

```kv
Input: cart, shipping address
Output: order ID, payment ID
Timeout: 10 s for each call to Payments
```

## B Fulfilment

```flow TB
Pick list -> Pick -> Pack -> Label -> Ship
Scanner <-> Pack: scan
Ship --> Pick list: next order
```

```steps
Pick list: The warehouse prints the items of one order.
Pick: A picker collects the items.
Pack: The packer checks the items and boxes them.
Label: The carrier label goes on the box.
Ship: The carrier collects the box.
```
````

The draft stays ordinary Markdown. Four rules make it an explorer page:

- Every `##` panel is a level, and the first is the overview. A level holds one `flow` and one `steps` block, before its first `###` line.
- The `steps` block (`<item>: <explanation>`, one line per item) sets the order of **Play** and of the item list within each `group`, and gives each item a one-line summary. Each item is a node of the `flow`, written as the node is.
- A `### <item>` line starts the details of that item, up to the next `###` line or the end of the level. Details can use any component: `kv`, a smaller `flow`, a table, a list or a code block. A `flow` inside details is not the diagram of the level. In `sheet` and `doc` pages `###` stays an ordinary heading.
- A node whose name equals the title of another level opens that level, with no link syntax. In the draft above, `Fulfilment` in level A opens level B.

Text of a level outside its `flow`, its `steps` block and its `###` sections (a short introduction, key numbers) shows in the sidebar when nothing is selected. The text before the first `##` is the page lead. `Name | subtitle` and `A <-> B` work in the `flow` of every template (see [Draft format](#draft-format)).

What the reader can do:

| Reader action | Result |
|---|---|
| Click or tap a node, or an entry in the item list | Selects it. The node, its direct neighbors and the edges between them stay at full strength and the rest dims. The sidebar shows the summary, the details and the related nodes, each with the direction and the label of its edge. |
| Click a related node in the sidebar | Selects that node. |
| Double-click a node that opens a level, or press **Open** in the sidebar | Opens that level, and the breadcrumb shows its chain of parents. A node that opens a level has a second outline behind it, like a stack of cards. |
| ← or →, **Previous** or **Next** | Moves through the steps in `steps` order. |
| **Play** | Selects each step in turn, every 1.6 seconds. Any click, tap or key press stops it. |
| Esc | Clears the selection. With nothing selected, opens the parent level. |
| Wheel, pinch, **+**, **−**, or dragging the canvas | Zooms or pans. **Fit**, or a double-click on an empty part of the canvas, shows the whole diagram. |
| Dragging the edge of the sidebar | Resizes it. A double-click on the edge resets the width; a button collapses it. |
| An address such as `page.html#B/Pack` | Opens level B with Pack selected. Opening a level adds a history entry, so Back returns to the level before. |
| **Document view** | Shows every level and every detail in one column. **Explorer view** switches back. |

- The header has one tab for each level and a breadcrumb. The parent of a level is the level from which the drill links first reach it, counting from the overview in draft order. A level that this walk does not reach has the overview as its parent. Esc goes up one parent.
- With nothing selected, the sidebar lists every item of the level and shows the text of the level. The items stand under a heading for each `group` of the diagram that holds a step: the groups in the order of their first step, the items of a group in `steps` order, and the items outside any group last.
- When the edges of a level form a loop, the layout keeps the chain you wrote first in reading order, and the edge written later is the one drawn backwards. In level B above, Pick list, Pick, Pack, Label and Ship read from top to bottom although `Ship --> Pick list` closes a loop. Only explorer pages do this.
- The diagram fits the canvas when a level opens. It never scales node text below about 11 px, so a large diagram opens at that scale and the reader pans. Selecting a node by any means brings it into view.
- Below 760 px of width the canvas sits above the sidebar and the tabs scroll sideways. On a right-to-left page the sidebar sits on the left and the header mirrors. With reduced motion, panning and dimming have no animation.
- Every node, tab, sidebar control and zoom control is reachable with Tab and works with Enter or Space. A node is announced by its name.

The **Document view** is one column, like a `doc` page, with every level, every diagram at full width and every detail. Print, **Export** (Copy as image, Download PNG, Save as PDF), `am export` and a browser without JavaScript all show it, so no detail is lost. With 3 or more levels it has an outline rail (`outline:` sets the side). **Reply** and **Remark** work in the Document view, and an `ask` block works in both views and answers into the reply. The explorer view has no Reply or Remark.

`am render` reports these errors, each with its draft line:

- A level without a `flow`, or with a second `flow` outside its `###` sections; a level without a `steps` block, or with a second one, also under a `###` line. When the level's only `flow` or `steps` block is under a `###` line, the error adds that the line makes it read as the details of a step. A `flow` in the details of a level that has its own `flow` is no error.
- A `### <item>` section whose item is not a step of its level, or a second section for the same item.
- Two levels with the same title, because a node opens a level by its title.
- A step written with line numbers, such as `Pick 3-4: ...`: the whole text before the colon is the item, so it is reported as an item that is not in the diagram, with a hint that explorer steps have no line numbers. If a node is named `Pick 3-4`, the step is fine.
- A draft with no `##` level.
- An explorer draft given to `am video`.
- The `steps` errors above, such as an item that is not in the diagram.

`cols`, `span`, `rows` and `bare` have no effect in an explorer draft, and `am render` warns with the draft line. A second, different subtitle for the same `flow` node is a warning in every template, and the first stays.

An explorer page uses only the existing theme tokens, so a theme needs no change. Its labels (Play, Document view, Open and the rest) are in every language file; other languages fall back to English. Full syntax: `am help explorer`.

## Use the CLI directly, without an agent

The CLI is `scripts/am.mjs` inside the skill folder.

````bash
AM=skills/answer-me-with-html/scripts/am.mjs

node $AM render examples/tcp.en.md                # render and open in the browser
node $AM render notes.md -o out.html --no-open    # choose the output file, don't open
node $AM render notes.md --theme shadcn           # pick a theme for this run
node $AM patch page.html --panel "Why three messages" < panel.md   # replace one ## panel, overwrite the same file
node $AM lint notes.md                            # writing check only
node $AM list                                     # list components
node $AM config                                   # view settings

# Read from stdin. This is how agents call it.
node $AM render - <<'AM_EOF'
## A One panel
```flow
A -> B: hello
```
AM_EOF
````

`am patch --panel` finds a panel by its title, its letter ID, or `ID title`. The stable key is an explicit letter ID (`## B Title`): it stays the same when the title changes. A panel without an explicit ID gets the next free letter, so its ID moves when you add or remove a panel before it. To rename a panel, patch it and start the new draft with the new heading, for example `## B New title`; you do not need `--replace`.

After you render the page again, an automatic ID can name a different panel, and a patch by that letter changes the wrong panel with no warning: the tool cannot tell it from a rename. Before you patch by letter, give the panels explicit letters in the draft.

Pages go to `~/.answer-me-with-html/pages/` by default. Set `AM_HOME` to move them. When the session may not write there (a host sandbox that allows writes only in the workspace), `am render` and `am video` without `-o` save the page in a private folder in the system temporary folder instead (`answer-me-with-html-<uid>/pages/`; mode 0700, and a folder that is not private to your user is refused) and say so; the system may clear it. `am clean` and `--replace` cover that folder, `am serve` does not. `am patch` never moves a page. A page or video without `-o` is named the same way as a saved draft (below): `<name>-<time>.html`, so a draft whose title is all Chinese gets a readable name from `file: tcp-handshake`. `-o` names a file, not a folder; use a name such as `page.html`. An explicit name without an extension is still a file, and the CLI prints a notice recommending `.html`. A page with STE, code or ref warnings does not open in the browser (add `--open` to open it anyway). To render the fixed draft again, run `am render … --replace <page>`: the earlier page is deleted once the new one is written, so `pages/` keeps one page per answer. A render lists every draft error at once, in line order, and writes no page. When the draft came from stdin (`am render -`) and has errors or warnings, it is saved as `drafts/<name>-<time>.md` in the data directory, where `<name>` is the draft's `file:` field, or the title when `file:` is missing or has no ASCII letter or digit, reduced to lowercase ASCII letters and digits (runs of other characters become one `-`, at most 24 characters, or `page` when none are left), and the output prints `draft: <path>`; the line numbers match that file, so edit the flagged lines there and run `am render <path>`. A draft in `drafts/` is deleted after a render with no warnings. A draft you give as a file is never copied. The default folder is private to your user (mode 0700), so other users on a shared host cannot read your pages; an existing `AM_HOME` folder keeps its mode.

## Export a page

`am export` writes a rendered page as an A4 PDF, as PNG slices, or both, so a page can be sent to a chat app that shows an `.html` file as source.

```bash
am export page.html --pdf page.pdf
am export page.html --png out/      # out/page-1.png, out/page-2.png ...
am export page.html --pdf page.pdf --png out/
```

- `--pdf` prints with the page's own `@media print` rules on A4, with background colors and no header or footer.
- `--png` renders in screen media at 1200 CSS px wide and 2x (2400 px), hides the interactive chrome (the toolbar, the reply and remark controls, the new-version notice) and cuts the page into slices no taller than 1800 CSS px. A cut falls in a gap between panels; a panel taller than 1800 CSS px is cut at the limit, so its text can span two PNG files. The folder is created when missing. A later export into the same folder removes `<page-name>-<n>.png` slices it did not write again, so a shorter page does not leave old slices behind. Other files, other names and other extensions stay. A slice that is the input page, or that cannot be removed, is left in place and the command reports it. Run one export of a page into a folder at a time: two at once can remove each other's slices.
- At least one flag is required. The page must be an existing `.html` file.
- It needs Chrome / Chromium / Edge and Node.js 22 or later (built-in `WebSocket`), like `am video --mp4` / `--webm`; set `AM_CHROME` when the browser is not in a usual place.
- A PDF or PNG is a picture: the page's reply, remarks, theme switch and Before/After switches do not work in it.

## Languages

The language of a draft sets the page's `lang` attribute, the language of the buttons and theme names, the fonts, and the video player labels. A draft can declare it with `lang:` in the header. Without it, the tool detects the language from the script of the text.

| `lang:` | `<html lang>` | Labels and fonts |
| :--- | :--- | :--- |
| `zh`, `zh-CN`, `zh-Hans` | as written (a bare `zh` becomes `zh-CN`) | Simplified Chinese |
| `zh-Hant`, `zh-TW`, `zh-HK`, `zh-MO` | as written | Traditional Chinese, with Traditional fonts first |
| `en`, `en-US` and other English tags | as written | English |
| `ja`, `ja-JP` | as written | Japanese, with Japanese fonts first |
| `he`, `he-IL` | as written | Hebrew, with Hebrew fonts first; the page is right to left |
| any other tag, such as `fr` or `ko` | as written | English labels |

A tag is written as you declare it: `zh-tw` and `zh_TW` both become `zh-TW`. An empty, `und` or invalid value is ignored and the text decides.

A right-to-left language (`he`, `ar`, `fa`, `ur`, `yi`) also gets `<html dir="rtl">`. The page mirrors: text, panels, tables, the outline rail (`left` and `right` mirror) and the toolbar start from the right; `flow`, `state`, `er` and `sequence` diagrams are drawn as their mirror image, so the first node or participant is on the right and arrows point left; timelines, trees and limits bars start from the right. Code blocks, diffs and inline code stay left to right, and so does any run of text with no right-to-left letter (a path such as `src/`, a key such as `lint:` at the start of a label, a domain, a signed number), so its punctuation stays where it was written. Hebrew has its own labels, Hebrew names for common frontmatter keys (`author`, `date`, `source`, `version` ...) and a day.month.year render date; the other right-to-left languages use English labels. A video page (`am video`) follows the same rule: the title block, the scenes, the captions, and the chapter strip start from the right, while the controls row (play button, clock, progress bar, speed and export) stays left to right, as in common video players. Exported MP4 and WebM files carry the mirrored picture.

| Script in the text | Detected as |
| :--- | :--- |
| Han | `zh-CN` (Simplified), or `zh-Hant` when more characters are written only in the Traditional form than only in the Simplified form |
| Han with kana | `ja` |
| Hangul | `ko` |
| Cyrillic, Arabic, Hebrew, Thai, Greek | `ru`, `ar`, `he`, `th`, `el` (the most common language of the script) |
| Latin | `en` |

Declare the language when you write a Latin-script language other than English, when a Chinese text is too short or too plain to show Traditional characters (characters both forms share say nothing, and the text stays Simplified), or when the exact language matters: Arabic script also writes Persian, and Cyrillic also Ukrainian.

A patched page keeps the language it had, unless the draft declares one.

Diagram text wraps by the unit the script uses: one Han, kana or fullwidth character, one word where the script writes spaces, and one dictionary word for the scripts that write none (Thai, Lao, Khmer and Myanmar), so a long word does not push a node wider than its budget. A word that does not fit the line on its own falls back to graphemes, so a combining mark stays with its base character. In a `flow` or `state` node or edge label, a literal `\n` forces a line break; each forced line still wraps by width. Group titles keep the text as written.

The writing check follows the language. Chinese, English and Japanese keep their rules. Any other language gets only the language-neutral ones: sentence length (in words, or in characters for CJK text) and paragraph length. A script that writes no space between words is measured in words found by the word segmenter, the same four scripts the diagrams wrap with.

## Your own theme

Put one JSON file per theme in `~/.answer-me-with-html/themes/`. The file name is the theme name, so `themes/notes.json` is the theme `notes`. Pick it like a built-in theme: `theme: notes` in the draft, `--theme notes`, or `am config set theme notes`. The agent writes the same draft, so a theme adds nothing to each answer.

```json
{
  "label": "Notes",
  "tokens": {
    "common": { "--font-sans": "\"IBM Plex Sans\", \"Noto Sans CJK SC\"" },
    "light": { "--bg": "#f7f5ef", "--paper": "#fffdf8", "--ink": "#1f1d1a" },
    "dark": { "--bg": "#14130f", "--paper": "#1c1b17", "--ink": "#eeeae0" }
  },
  "css": "& .am-panel-head { letter-spacing: 0.01em; }"
}
```

- Light and dark must each set every color variable. `am help theme` lists them and shows the whole format.
- Name installed fonts only. The default fonts are added as the fallback, so a reader without your fonts still gets readable text.
- In `css`, start every selector with `&`. It stands for the theme's root, so the rules apply only under this theme.
- Page font sizes follow the reader's `scale` setting. Use `var(--am-fs-*)` (the page text sizes) or `calc(Npx * var(--am-scale, 1))`; the toolbar keeps its size.
- `font` (optional) names a font this tool ships. Every page that carries the theme embeds it, so a reader can switch to the theme and sees its font with no network; a page that carries no theme naming a font does not grow. The only value for now is `bangers` ([Bangers](https://github.com/googlefonts/bangers), SIL OFL 1.1); use the family in `css`, for example `& .am-head h1 { font-family: "Bangers", Impact, sans-serif; }`. A version that does not know the field ignores it and shows the fallback font. Video pages do not embed the font.
- `requires` (optional) is the oldest version of this tool the theme supports, as `x.y.z`. On an older version the theme is skipped with `needs Answer me with HTML x.y.z or newer`; a version that does not know the field ignores it.
- Keep the file self-contained: no `url()` or `image-set()` to `http:`, `https:` or `//`, no `@import`, no `@font-face` and no backslash escapes (they can hide a link from the check). A link would send a request every time someone opens a page, and pages work offline. `am theme check` warns about them; your existing theme keeps working. The theme catalog and `am theme add` reject them.
- Each page carries the built-in themes plus every installed user theme in its toolbar picker, so it still opens on any machine and the reader can switch to any theme you installed.
- `am theme check notes` reports missing variables, invalid colors and low contrast in light and dark, warns about external resources, and renders two specimen pages with every component.

The classes your `css` may target stay stable: a later version keeps every one of them, and never adds a required color variable.

| Part | Classes |
| :--- | :--- |
| Page head | `.am-head`, `.am-head h1`, `.am-head-meta`, `.am-intro` |
| Panel | `.am-panel`, `.am-panel--bare`, `.am-panel-head`, `.am-panel-head h2`, `.am-panel-id`, `.am-panel-meta`, `.am-panel-body` |
| Content | `.am-md`, `.am-callout`, `.am-callout--ok`, `.am-callout--warn`, `.am-callout--err`, `.am-callout-title`, `.am-kv` |
| Drawing frame | `.am-frame`, `.am-ruler` |
| Comment button | `.am-comment-btn`, `.am-comment-btn--on` |

### Diagram tokens

A theme restyles what is inside a diagram (flow, state, sequence, er, the boxes of a tree, and the bars, lines and slices of a chart) with tokens, not with selectors: set them in `tokens` and every diagram follows. They are all optional. A theme that sets none draws the diagrams it always did, and an older version ignores them.

| Part | Tokens | Default |
| :--- | :--- | :--- |
| Node (flow, state, er, tree box) | `--node-fill`, `--node-stroke`, `--node-width`, `--node-radius`, `--node-shadow`, `--node-text` | `--paper`, `--line`, `--bw`, 3px (state: 8px; the tree box: `--radius`), none, `--ink` |
| Highlighted node (`*`) | `--hi-fill`, `--hi-stroke`, `--hi-text` | `--accent-bg`, `--accent`, `--accent` |
| Edge and message | `--edge-color`, `--edge-width`, `--edge-label` | `--ink-2`, 1.3, `--accent` |
| Sequence actor (and the box of a `== divider ==`) | `--actor-fill`, `--actor-stroke`, `--actor-text` | `--node-fill`, `--node-stroke`, `--node-text` |
| Sequence note | `--note-fill`, `--note-stroke`, `--note-width`, `--note-radius` | `--warn-bg`, `--warn`, 1, 2px |
| Group box (flow) | `--cluster-fill`, `--cluster-stroke` | `--fill`, `--line-2` |
| Lifeline | `--lifeline-color` | `--ink-3` |
| Chart series (`chart`) | `--series-1`, `--series-2`, `--series-3`, `--series-4`, `--series-5`, `--series-6` | `#4e79a7`, `#f28e2b`, `#e15759`, `#76b7b2`, `#59a14f`, `#b07aa1` in light mode; `#7aa6d6`, `#f5a55a`, `#ef7f80`, `#8fd0cb`, `#7cc472`, `#c99bbd` in dark mode |

- `--node-width`, `--edge-width`, `--node-radius`, `--note-width` and `--note-radius` take a number or a `px` or `em` value (a bare number means px). `--node-radius` also rounds actors and does not change the pill and diamond shapes. `--node-shadow` is `none` or one or more `drop-shadow(...)`, for example `drop-shadow(3px 3px 0 #111111)`, and also casts the shadow of actors. Any other value is an error, and the theme is skipped.
- Colors are any CSS color. In light and dark mode `am theme check` reads these pairs and needs 4.5:1, only when the theme sets one side: `--node-text` on `--node-fill`, `--hi-text` on `--hi-fill`, `--actor-text` on `--actor-fill`, `--ink` on `--note-fill`, and `--edge-label` on `--paper`. Dark mode keeps the light value of a token it does not set, so set both.
- The series colors are read as graphics, not as text. `am theme check` warns when a `--series-N` has less than 3:1 against `--paper`, in light or dark, only when the theme sets that token. It is a warning, not an error, because the bars carry their value and the legend and the data table name each series. A theme that sets none gets the default palette; some of its colors (the orange and the teal) are below 3:1 on a white `--paper`.
- A token value goes through the same external-resource check as `css`: no `url()` or `image-set()` to `http:`, `https:` or `//`, and no backslash. `am theme check` warns; the catalog and `am theme add` reject.
- There is no token for the font family, size, weight or letter spacing in a diagram. The CLI measures diagram text for the sans font, so a different font would overflow its box.
- The corner radius needs Safari 17.4 or newer; an older Safari draws the default radius.

### Theme catalog

[answer-me-with-html.com/themes/](https://answer-me-with-html.com/themes/) shows ready-made themes, each drawn live in light and dark, with the commands that install it: `comic`, `manga` and `pop`, which use the Bangers font. A catalog theme is one file in your themes folder; once installed, every new page carries it in its toolbar theme picker. The catalog list is at [/themes/index.json](https://answer-me-with-html.com/themes/index.json) (name, version, size and sha256 of every file), and the files are in [`marketplace/themes/`](../marketplace/themes). To make a theme and submit it to the catalog, ask your agent to follow [/themes/make.md](https://answer-me-with-html.com/themes/make.md); for the other ways (the website editor, an issue form or a PR), see [CONTRIBUTING.md](../CONTRIBUTING.md#theme-catalog).


#### Install a theme: `am theme add`

```bash
am theme add comic --use       # download, check and save the theme, and make it the default
am theme list [--remote]       # built-in themes, then yours with version and source
am theme update [name]         # update themes that came from the catalog
am theme remove <name>         # delete a theme file
```

- `am theme add <name>` reads the catalog index (`https://answer-me-with-html.com/themes/index.json`, or the URL in the `AM_CATALOG_URL` environment variable: https only, or http for `localhost`, `127.0.0.1` and `[::1]`, because over plain http the index and the file could both be swapped and the sha256 would prove nothing; a redirect to an address that breaks this rule is refused), downloads `themes/<name>.json` from the same address, and checks its size and sha256 against the index. It then runs the checks of the catalog CI: a valid theme file, no contrast error, no external resource. It saves the file to `~/.answer-me-with-html/themes/<name>.json` through a temporary file, so an interrupted run leaves no half file. Only catalog names work, not URLs or paths. A theme that `requires` a newer version is refused with the version it needs. Network calls time out after 8 seconds.
- `--use` also sets the default theme, the same as `am config set theme <name>`. It asks nothing else. Without it, the installed theme is still in every new page's picker; use `am config set theme <name>` to make it the default later.
- A file with that name that is not the catalog's is never overwritten, because it may be your own theme: the command stops and suggests `--force`. The identical file is reported as already installed. A file that is still exactly what the catalog gave you is replaced by a newer version without `--force`.
- Where each theme came from is recorded in `state.json` in the data folder (`catalogThemes`: name, version and sha256 of the installed file). The themes folder holds theme files only. Without a record, a file counts as your own (`local`).
- `am theme list` needs no network. A file you changed after installing shows as `catalog, edited`. `--remote` also reads the catalog and marks themes with an update and themes you do not have.
- `am theme update` replaces each theme that came from the catalog and is unchanged since the install; a file you edited is skipped with a note (`am theme add <name> --force` replaces it). `am theme update <name>` does one theme.
- `am theme remove <name>` deletes the file and its record (never a built-in theme). If it was the default theme, the default goes back to `auto`. Pages already made keep their look, because a page embeds the themes it was made with.
- The output prints theme names and versions only. Labels and descriptions from the catalog are for the website and are never printed, so the text of a catalog cannot reach an agent through the command.
- Versions before 0.5.3 have no `am theme add`: save the file by hand, as the catalog page shows (`curl` or PowerShell).

## Opening pages from a remote machine

If your agent runs on a remote or headless machine, `am serve` lets you open its pages in your own browser over `http://`. Run it in a terminal on that machine and leave it running:

````bash
am serve              # http://127.0.0.1:8765, Ctrl-C to stop; --port N changes the port (0 picks a free one)
ssh -L 8765:127.0.0.1:8765 user@host   # on your own computer, then open the links in your browser
am serve --lan        # also listen on the local network (0.0.0.0), only on a network you trust
am serve --public-url https://pages.example.com   # links use this address, for a reverse proxy or tunnel that adds TLS
am serve --tailscale  # listen on your Tailscale address only; open the links from any device on your tailnet
````

- While it runs, `am render`, `am patch` and `am video` print a `link:` line for each page they write into `~/.answer-me-with-html/pages/` or `videos/`, and the agent gives you that link instead of a `file://` one.
- In an app with a built-in browser panel (OpenAI Codex), the agent also opens that link in the panel, unless `open` is `off`.
- The Claude desktop app shows a `file://` link or file card as HTML source in its file pane, and its browser panel does not open `file://` pages. To read the page rendered, open it in a web browser, or run `am serve` and open the `link:` URL in a browser. When the agent runs on a remote machine, reach that server through the SSH tunnel above.
- By default the server listens on `127.0.0.1` only, and the SSH tunnel is the recommended way to reach it. There is no password and no TLS.
- `--lan` makes the server listen on `0.0.0.0`, every IPv4 interface and not only the address in the links, so another computer on the same network can open the links. It prints every LAN address with a warning, and the links use the first one: 192.168.x.x before 10.x.x.x before 172.16-31.x.x. The connection is plain HTTP and the token in a link is a bearer secret, so anyone on that network who sees the traffic or the link can open the page. Use it only on a trusted network, behind a firewall.
- `--public-url https://host` is for a reverse proxy or tunnel that you run in front of `am serve` and that adds TLS. It sets the address that `link:` lines start with and the `Host` name the server accepts. It does not create TLS or open any port itself. Give it an origin only, with no path. Without `--lan` the server still listens on `127.0.0.1`, so the proxy must run on the same machine, and it must pass on the original `Host` header.
- `--tailscale` listens only on this machine's Tailscale IPv4 address (not `0.0.0.0`, not `127.0.0.1`), so only devices on your tailnet reach it. Links start with the MagicDNS name (`http://<machine>.<tailnet>.ts.net:<port>`) or, when MagicDNS is off, the Tailscale address. The connection is plain `http://`, but traffic inside the tailnet is WireGuard-encrypted. It reads `tailscale status --json` and changes no Tailscale configuration. It needs the `tailscale` CLI on `PATH` (on macOS the app's bundled CLI also works) and a logged-in, running Tailscale. It cannot be combined with `--lan` or `--public-url`. Its links survive restarts: the secret is kept in `~/.answer-me-with-html/serve-secret`, so a bookmark on your phone keeps working; to revoke every link, stop the server, delete that file and start the server again. If the listen fails with "cannot assign requested address" (Tailscale in userspace-networking mode has no interface), use the HTTPS recipe below for tailnet devices; `--lan` reaches only devices on the same local network.
- `--secret-file <path>` keeps the link secret in a file instead of making a new one at each start, so links survive restarts. The file holds 64 lowercase hex characters and only you can read it (mode 0600); it is created when missing. `am serve` refuses a file that group or others can read.
- HTTPS on a tailnet with HTTPS certificates enabled: run `tailscale serve --bg 8765`, then `am serve --public-url https://<machine>.<tailnet>.ts.net`. `tailscale serve` passes the `.ts.net` `Host` through, which is what `--public-url` accepts. Enabling HTTPS publishes your machine names in Certificate Transparency logs ([details](https://tailscale.com/kb/1153/enabling-https)). `tailscale serve --https=443 off` undoes it.
- On a phone, Reply answers, comments and remarks given on an `http(s)` link are saved to the server as you type, so a tab the browser discards still shows them when you open the same link again. They survive a restarted `am serve` only when the server keeps its secret (`--secret-file` or `--tailscale`): the link stays the same, while a new secret makes a new link that does not find the old record. They live in `~/.answer-me-with-html/serve-state/` (one file per page, named by a hash of the page token, readable only through that token); rendering the page again stops restoring them, and the record stays until `am clean` removes it. A page opened from `file://` keeps them in the browser's local storage, as before.
- Without those flags the server answers only to `localhost`, `127.0.0.1` and `[::1]`; a request for any other host name or IP is a 404. Do not expose the port to the internet.
- Links are per page: each one carries a token for that one page, and it does not open any other page. They stop working when the server restarts, unless the secret is kept in a file (`--tailscale`, `--secret-file`). The server shows no folder listing and serves only `.html` files.
- Treat a link as the password of its page: anyone who can reach the port and has the link can open the page, including other users of the same machine. Share it only with yourself.
- Give the tunnel a local port of its own. Do not reuse a port where you opened pages from another server or another host: a page from that other server could have left a service worker in your browser for that address, and it would see the pages served there later.
- Each page opens in a browser sandbox of its own, so a script in one page cannot read another. Because of that, Reply answers, comments and remarks on an `http://` link are saved to the server as you type, so closing the page and opening the same link again brings them back (see `am serve` below).
- An open page reloads by itself when its file changes, for example after `am patch` or a new render to the same file, and keeps its scroll position. If you have already answered, commented or marked something on the page, it does not reload; it shows "Page updated · Reload" instead, so you can copy your reply first. The server adds this to the pages it sends, not to the files: a page opened from `file://` does not reload. The page listens on `/e/<token>/<file>` with the token of its own link, and that link carries only "changed", never the page.

## Updating and cleaning up

**Updating.** Updates are manual, and the tool tells you when one is out. Once a day, a background process downloads this project's `package.json` and `highlights.json` from GitHub to read the latest version number and its highlights. Nothing about you or your pages is sent, and the page you asked for never waits on it. When there is a newer version, the next render adds a one-line notice and the agent asks whether you want to update. Each page made while you are out of date also has a "New version" button at the start of the toolbar; click it for up to three highlights of the new version in the page language, the update command and a copy button. `am serve` takes the button out of a page it sends to another device (`--lan` or `--public-url`), and the page itself never goes online. Turn this off with `/answer-me-with-html:config update_check off`.

| Installed with | Update with |
| :--- | :--- |
| `npx skills add` | `npx skills update answer-me-with-html -y`, or tell your agent "update answer-me-with-html" |
| `git clone` + `npm link` | `git pull && npm install` in the repository |
| DeepSeek Harness plugin | `dsh plugin --profile <profile> up <package>`; the update notice fills in the profile and the package |
| Claude Code plugin | In a terminal run `claude plugin update answer-me-with-html@answer-me-with-html` (or open `/plugin` → Installed → Update now), then `/reload-plugins`. To update automatically, turn on auto-update for this marketplace in `/plugin` → Marketplaces. Claude Code leaves it off for third-party marketplaces |

**Cleaning up.** Pages, videos and the narration cache build up in `~/.answer-me-with-html/`. If that folder grows past 200 MB, or passes 20 MB with no cleanup for 30 days, the agent asks once a week whether to clean it. Nothing is deleted without your OK.

- `/answer-me-with-html:clean` (plugin), or say "clean up the pages", previews first and then asks.
- `am clean` deletes pages, videos and saved drafts older than 30 days and empties the narration cache, and removes project sub-folders of `pages/` that become empty after deletion. `--days N` changes the cutoff, `--all` removes every page, video and draft, and `--dry-run` only shows what would go. Your settings and themes are always kept. If `pages`, `videos` or `cache` is itself a symlink, it is skipped: `am clean` never touches the files it points to, and the size count and cleanup hint ignore it. A folder that cannot be read is skipped too: its files are left out of the size count and the cleanup hint, so the size you see can be lower than the real use, and `am clean` does not delete them. With a custom `pages_dir`, only page files named `<slug>-<stamp>.html` are deleted there; your other files stay.

**Old always-on plugin.** It is gone from this repository, but your copy keeps adding the reminder until you remove it. Run `/plugin uninstall answer-me-with-html-always@answer-me-with-html`, then add the always-on rule from the [README](../README.md#always-on-mode-recommended).

## Settings

| Key | Default | What it does |
| :--- | :--- | :--- |
| `open` | `on` | Open each page in the browser after it is made. Turn it off if pop-ups interrupt you |
| `theme` | `auto` | Default theme: `auto` (paper for long text, blueprint for diagrams), `blueprint`, `shadcn`, `paper`, or your own theme |
| `mode` | `auto` | Default color mode: `auto`, `light` or `dark` |
| `style` | `80` | Writing check: `off`, `80` (warn only) or `strict` (refuse to render) |
| `scale` | `1` | Text size on the page: 0.8–1.5 in steps of 0.05. 1.2 makes text 20% larger; diagrams and charts grow with it. The toolbar's A− / A+ buttons change it too; the choice is remembered in this browser and wins over this setting, but under `am serve` it lasts for the tab only |
| `pages_dir` | empty | Folder for generated pages. Empty means `pages/` in the data directory; a leading `~` is your home folder, and a relative path is inside the data directory. `am render`, `am theme check`, `--replace` and `am serve` all follow it. `am clean` deletes only the `<slug>-<stamp>.html` files it generated there, so other files in your folder stay |
| `group` | `off` | Put generated pages into a sub-folder of `pages/`: `off` keeps `pages/` flat, and `project` saves them under `pages/<project>/` using the git top-level folder name (or the current folder name outside a repo). See the note below |
| `update_check` | `on` | Check GitHub for a new version once a day and mention it. Never updates by itself |
| `close_after_reply` | `off` | Close the page tab 3 seconds after you copy the reply, with a countdown and a Keep open button. See the note below |
| `comments_open` | `off` | Open the comment box of every panel on a new page, even when it is empty. The reader can still close a box; an empty box is not counted as a comment. `am render` and `am patch` follow the setting at the time they run |
| `mirror_asks` | `on` | Put the page's asks into the host's question tool after the reply, when the host can ask questions. `off` leaves the page's Reply button as the only answer channel; see the note below |
| `resize` | `off` | Drag a content edge or use the Page width menu on doc and sheet pages and in the Document view of explorer pages. The canvas keeps its own sidebar controls. `am patch` preserves the page's setting |
| `colophon` | `on` | Show the "Generated by Answer me with HTML · time · ★ Star on GitHub" line above the title. `off` leaves it out of pages made or patched afterwards; the `generator` meta tag stays |
| `voice` | `auto` | Video narration: `auto` (ElevenLabs if `ELEVENLABS_API_KEY` is set, else system voice), `elevenlabs`, `local`, `cmd` (the command-line TTS in `AM_TTS_CMD`, see [Command voice](video.md)), `system` or `off` |

Settings live in `~/.answer-me-with-html/config.json`. A theme written in a draft beats the default. `--open` and `--no-open` affect one run only.

`close_after_reply` applies to pages made while it is on. A page that `am serve` sends keeps its answers on the server, so with this setting on they survive the closed tab; the clipboard still holds the reply. A browser refuses to close a tab after a link in the page has moved it (for example a contents link), and then the page says that you can close the tab yourself.

`mirror_asks` is on by default. When it is off and a page has asks, `am render` and `am patch` print `! Ask mirroring is off: …`, and the agent follows that line instead of putting the page's asks into the host's question tool. The page's Reply button is then the only answer channel. Turn it off with `am config set mirror_asks false`.

`group` is `off` by default. Turn it on with `am config set group project` to put pages into `pages/<project>/<slug>-<stamp>.html` (or inside your configured `pages_dir`). The project name is normalized into an ASCII slug; running from your home directory or a filesystem root leaves pages directly in `pages/`. Pass `--group <name>` or set `AM_GROUP=<name>` to override the sub-folder name for hosts that invoke the CLI from another directory. `--replace`, `am patch`, `am serve` and `am clean` all work with pages in sub-folders.

## Less proactive

By default the agent makes a page whenever one would help. If that is too much, pick one of two ways. Do not combine either with always-on mode.

**Only when you ask in words.** Add this rule to your rules file, such as `~/.claude/CLAUDE.md` or `AGENTS.md`:

> Do not use the answer-me-with-html skill unless I ask for a page, a diagram or a visual explanation, or say I don't get it.

The rule survives updates. The agent still sees the skill, so it follows the rule by judgment.

**Only with the slash command (Claude Code).** Add `disable-model-invocation: true` to the frontmatter of the installed `SKILL.md`, such as `~/.claude/skills/answer-me-with-html/SKILL.md`. The agent then never sees the skill, and a page appears only when you type `/answer-me-with-html`. An update replaces the file, so add the line again afterwards. See the [Claude Code skills docs](https://code.claude.com/docs/en/skills).

## Writing check

Answer me with HTML turns the parts a machine can check into an English and Chinese rule set, and runs it on every render:

- **Length:** Steps stay under 20 English words or 35 Chinese characters. Descriptions stay under 25 words or 45 characters. Paragraphs have at most 6 sentences.
- **Words:** Prefer common words: "use", not "utilize"; "before", not "prior to". In Chinese, drop empty verbs: write 优化, not 进行优化.
- **Chinese vocabulary:** Common typos (登陆 → 登录), vague quantities (尽快, 若干, 大概, 多次), 以上 / 以下 / 以内 after a number (the endpoint is ambiguous), and one-meaning-one-word choices (单击 → 点击, 键入 → 输入, 入参 → 参数). Only the entries that are almost never wrong, taken from [Simplified Technical Chinese](https://github.com/mzopedia/simplified-technical-chinese), a controlled Chinese modelled on the STE method.
- **Style:** Flags English passive voice in steps (descriptions may use it), three or more 的 in one sentence, stock phrases such as 赋能 and 闭环, and opening or closing filler such as 下面我来 and 希望对你有帮助.
- **Japanese:** A draft with kana is treated as Japanese: the page buttons are in Japanese and the page gets `lang="ja"`. Only the length rules apply, with the Chinese character limits. Write `lang: ja` in the draft to force it.
- **Other languages:** Any other language gets only the length rules: sentences in words (characters for Chinese and Japanese text), paragraphs in sentences. The English and Chinese word lists and the passive-voice rule do not run on it.

Set the strictness with `/answer-me-with-html:config style strict`, or per page with `style:` in the draft.
