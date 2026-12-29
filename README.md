<p align="center">
  <img src="docs/logo.svg" width="64" height="64" alt="Answer me with HTML logo">
</p>

<h1 align="center">Answer me with HTML</h1>

<p align="center">
  <b>An agent skill. Ask a hard question, get a page you can actually read instead of a wall of text.<br>The model writes about 1/8 of the tokens it would need to hand-write the HTML.</b>
</p>

<p align="center">
  <a href="https://github.com/QingYunA/answer-me-with-html/releases"><img src="https://img.shields.io/github/v/release/QingYunA/answer-me-with-html?style=flat-square&logo=github&labelColor=16181d&color=2ea44f" alt="Release"></a>
  <a href="https://github.com/QingYunA/answer-me-with-html/stargazers"><img src="https://img.shields.io/github/stars/QingYunA/answer-me-with-html?style=flat-square&logo=github&labelColor=16181d&color=2ea44f" alt="Stars"></a>
  <img src="https://img.shields.io/badge/works%20with-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Cursor%20%C2%B7%20OpenCode%20%C2%B7%20Pi%20%C2%B7%20DeepSeek%20Harness-2ea44f?style=flat-square&labelColor=16181d" alt="Works with Claude Code, Codex, Cursor, OpenCode, Pi, DeepSeek Harness">
  <a href="https://www.theagenticleaderboard.com/alternatives/answer-me-with-html/"><img src="https://www.theagenticleaderboard.com/badges/new/answer-me-with-html.svg" alt="The New 100"></a>
  <a href="https://ko-fi.com/yunqing_love"><img src="https://img.shields.io/badge/Ko--fi-support-ff5e5b?style=flat-square&logo=kofi&logoColor=white&labelColor=16181d" alt="Support on Ko-fi"></a>
  <a href="https://afdian.com/a/cyan_yunchen"><img src="https://img.shields.io/badge/%E7%88%B1%E5%8F%91%E7%94%B5-support-946ce6?style=flat-square&labelColor=16181d" alt="Support on Afdian"></a>
</p>

<p align="center">
  <a href="https://answer-me-with-html.com/"><b>Website</b></a> · <a href="#install">Install</a> · <a href="#what-you-get">Features</a> · <a href="#explainer-videos">Videos</a> · <a href="#always-on-mode-recommended">Always-on</a> · <a href="docs/reference.md">Reference</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <img src="docs/images/hero-showcase.png" alt="Six real v0.6.6 pages rendered in built-in light themes: blueprint sheet with sequence diagram and bar chart, interactive explorer, side-by-side steps flow and code walkthrough, multi-endpoint API contract diff, visual ask decision cards, and narrated explainer video player" width="100%">
</p>

Ask questions the way you always do. The agent writes a short Markdown draft, and the bundled CLI renders a single offline HTML page in about 50 ms:

https://github.com/user-attachments/assets/d3063a28-5dfd-4c44-a562-be901c49b249

<p align="center"><sub>24-second demo. Turn the sound on for the music.</sub></p>

## Install

You need [Node.js](https://nodejs.org/) 20 or newer. No `npm install` is needed — the CLI is bundled inside the skill.

**Let your agent install it (recommended):** paste this into Claude Code, Codex, Cursor, OpenCode, or another agent:

> Install Answer me with HTML: read https://raw.githubusercontent.com/QingYunA/answer-me-with-html/main/INSTALL.md and follow it.

[INSTALL.md](INSTALL.md) handles detection, keeps existing installs, checks the result with a TCP handshake page, and reports back once.

**Or run one command** (supports 70+ agents via [vercel-labs/skills](https://github.com/vercel-labs/skills)):

```bash
npx skills add QingYunA/answer-me-with-html
```

<details>
<summary>Other install methods (Claude Code plugin, DeepSeek Harness, manual)</summary>

**Claude Code plugin:**

```
/plugin marketplace add QingYunA/answer-me-with-html
/plugin install answer-me-with-html@answer-me-with-html
```

**DeepSeek Harness plugin** (use your active profile; `web` is the shipped one):

```bash
dsh plugin --profile web add github:QingYunA/answer-me-with-html
```

**Manual copy** (Codex `~/.codex/skills/`, Cursor `~/.cursor/skills/`, OpenCode `~/.config/opencode/skill/`):

```bash
git clone --depth 1 https://github.com/QingYunA/answer-me-with-html.git /tmp/answer-me-with-html
cp -R /tmp/answer-me-with-html/skills/answer-me-with-html ~/.claude/skills/answer-me-with-html
```

</details>

### Always-on mode (recommended)

By default the agent only builds a page for hard questions. Turn on always-on mode to attach a compact 2–4 panel page to every conclusion, plan, or review — rendered quietly with no pop-up browser window. Clear old pages anytime with `am clean`.

<details>
<summary>Rule to paste into <code>CLAUDE.md</code> or <code>AGENTS.md</code></summary>

> Turn on always-on mode for Answer me with HTML: add a global rule — "[answer-me-with-html always-on] Whenever a reply gives a conclusion, summary, plan, comparison, review or explanation, even a short one, also make a page with the answer-me-with-html skill (2 to 4 panels for routine answers), render it with --no-open before you write the reply, and end the reply with the page link in the format SKILL.md specifies for your host. Skip casual chat, one- or two-sentence replies with no conclusion, pure command output, and requests for plain text. An internal report to another agent is not a user reply: return the findings and evidence the parent asked for, and make no page unless the task explicitly asks for one."

Delete the rule to turn it off, or see [less proactive](docs/reference.md#less-proactive) for fewer pages.

</details>

## What you get

- **Diagrams and charts:** `sheet` boards, `flow`, `sequence`, `state`, `er`, `class`, `api`, and bar/line/pie `chart` components — all laid out by code with zero guessed SVG coordinates.
- **Interactive reading:** drill down across architecture levels with `explorer`, link diagrams to code lines with `steps`, and switch `Before / Changes / After` on structural diffs.
- **Answer on the page:** choose between visual `ask cards`, leave block-level `Remark` notes, copy one `Reply` back to the agent, and quote real project code via `src=` `lines=`.
- **Single file, offline:** zero CDN links or external fonts. Edit one panel in place with `am patch`, export PNG/PDF with `am export`, or open pages on your phone with `am serve --tailscale`.

<details>
<summary>All 16 components</summary>

| Component | Good for |
| :--- | :--- |
| `flow` | Architecture, call chains, decision branches, groups, and databases |
| `state` | State machines with initial, final, and self-transition edges |
| `er` | Entities, PK / FK / UK columns, and crow's-foot relationships |
| `class` | UML classes, interfaces, attributes, methods, and relations |
| `api` | HTTP / RPC contracts and multi-endpoint diffs |
| `sequence` | Messages between several actors over time |
| `tree` | Folders, modules, and taxonomies |
| `timeline` | History, releases, and phases |
| `limits` | Current values against limits |
| `chart` | Multi-series bar, line, or pie charts with highlighted rows |
| `annot` | Word-by-word notes on a sentence |
| `kv` | Metadata and drawing title blocks |
| `callout` | Conclusions, tips, and warnings |
| `ask` | Decisions answered on the page (optional preview cards) |
| `steps` | Diagram-to-code or step-by-step walkthroughs |
| Code & Table | Real quoted code (`src=` `lines=`), `ok` / `no` / `warn` badges, and `{table sort filter}` |

Full syntax: `am help <component>` or the [reference](docs/reference.md).

</details>

Three built-in themes (`blueprint`, `shadcn`, `paper`) adapt automatically to content, with light and dark modes in the toolbar — plus optional extra themes in the [theme catalog](https://answer-me-with-html.com/themes/):

<p align="center">
  <img src="docs/images/themes-builtin.png" alt="Same TCP handshake page rendered in the three built-in light themes: blueprint, shadcn cards, and paper" width="100%">
</p>

## Why not just ask for HTML?

When a model hand-writes HTML, about 79% of its output is SVG coordinates, CSS, and tags; only 21% is content. Here the model writes a short Markdown draft, and the CLI (`marked` + `@dagrejs/dagre`) handles layout and drawing:

````markdown
---
title: TCP three-way handshake
---
## A Three-way handshake
```sequence num
Client -> Server: SYN, seq=x
Server -> Client: SYN+ACK, seq=y, ack=x+1
Client -> Server: ACK, ack=y+1
```
````

| (3 topics × 3 runs, medians, Claude Sonnet 5.5) | Ask for HTML directly | Answer me with HTML | |
| :--- | ---: | ---: | :--- |
| Output tokens | 4,893 | **612** | **8× fewer** |
| Time | 31 s | **12 s** | **2.6× faster** |

Token counts live in [bench/corpus/tokens.json](bench/corpus/tokens.json) (`node bench/corpus.mjs` reproduces them); total turn cost and explainer-video savings (about 18× fewer tokens, 12× faster) are in [bench/README.md](bench/README.md).

## Explainer videos

Ask for a 3Blue1Brown-style explainer video ("make a 3b1b-style video on the TCP handshake"). Add one narration line per beat, and `am video` builds an offline player with camera focus on `[Node]`, chapters, speed control, and in-browser export (`--mp4` / `--webm` from the CLI). Full guide: [docs/video.md](docs/video.md).

````markdown
## Both sides wait
```sequence
Client -> Server: SYN
Server -> Client: SYN-ACK
```
> The client sends a SYN to ask for a connection.
> The [Server] answers with a SYN-ACK.
````

<p align="center"><img src="docs/images/video-en.png" alt="Four frames from a generated explainer video in the blueprint style" width="820"></p>

## More docs

| Topic | What's inside | Where |
| :--- | :--- | :--- |
| Settings, update & cleanup | Every config key, slash commands, updating, and cleaning old pages | [settings](docs/reference.md#settings) · [cleanup](docs/reference.md#updating-and-cleaning-up) |
| STE writing check | Sentence length, plain words, passive voice, and strict mode | [writing check](docs/reference.md#writing-check) |
| Compare alternatives | How this differs from Archify and GenUI plugins | [docs/compare.md](docs/compare.md) |
| Video guide | TTS options, `--audio-map`, `--voice cmd`, and exports | [docs/video.md](docs/video.md) |
| Development | `npm test`, `npm run build`, snapshots, and PR conventions | [CONTRIBUTING.md](CONTRIBUTING.md) |

## Community

- [Discord](https://discord.gg/sYQuRRZNzQ) · QQ group: `1127099407` · [LINUX DO](https://linux.do) · [AtomGit](https://atomgit.com/weixin_43367137/answer-me-with-html) · [GitHub issues](https://github.com/QingYunA/answer-me-with-html/issues)

## Star History

<a href="https://star-history.com/#QingYunA/answer-me-with-html&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
  </picture>
</a>

## License

[MIT](LICENSE). The Bangers font that a theme can embed is under the [SIL Open Font License 1.1](skills/answer-me-with-html/licenses/OFL-Bangers.txt).
