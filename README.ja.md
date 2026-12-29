<p align="center">
  <img src="docs/logo.svg" width="64" height="64" alt="Answer me with HTML のロゴ">
</p>

<h1 align="center">Answer me with HTML</h1>

<p align="center">
  <b>エージェントスキルです。難しい質問をすると、テキストの壁ではなく、ちゃんと読めるページが返ってきます。<br>モデルが書くトークンは、HTML を手書きする場合の約 1/8 です。</b>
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
  <a href="https://answer-me-with-html.com/"><b>Web サイト</b></a> · <a href="#インストール">インストール</a> · <a href="#できること">機能</a> · <a href="#解説動画">動画</a> · <a href="#常時モードおすすめ">常時モード</a> · <a href="docs/reference.md">リファレンス</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/images/hero-showcase.png" alt="組み込みライトテーマで描画された v0.6.6 の実例 6 点：シーケンス図と棒グラフのブループリントシート、インタラクティブな Explorer、図とコードの連動ガイド、複数エンドポイントの API 差分、ビジュアルな選択カード、解説動画プレーヤー" width="100%">
</p>

いつもどおり質問するだけです。エージェントが短い Markdown の下書きを書き、同梱の CLI が約 50 ms でオフライン対応の単一 HTML ページを描画します。

https://github.com/user-attachments/assets/d3063a28-5dfd-4c44-a562-be901c49b249

<p align="center"><sub>24 秒のデモです。音をオンにすると音楽が流れます。</sub></p>

## インストール

[Node.js](https://nodejs.org/) 20 以降が必要です。`npm install` は不要で、CLI はスキル内に同梱されています。

**エージェントにインストールしてもらう（おすすめ）：** 次の文を Claude Code、Codex、Cursor、OpenCode などに貼り付けてください。

> Answer me with HTML をインストールして：https://raw.githubusercontent.com/QingYunA/answer-me-with-html/main/INSTALL.md を読んで、その手順に従ってください。

[INSTALL.md](INSTALL.md) が環境判定、既存インストールの保持、TCP ハンドシェイクページでの動作確認、完了報告まで自動で行います。

**または 1 コマンドで導入**（[vercel-labs/skills](https://github.com/vercel-labs/skills) 経由で 70 以上のエージェントに対応）：

```bash
npx skills add QingYunA/answer-me-with-html
```

<details>
<summary>その他のインストール方法（Claude Code プラグイン、DeepSeek Harness、手動コピー）</summary>

**Claude Code のプラグイン：**

```
/plugin marketplace add QingYunA/answer-me-with-html
/plugin install answer-me-with-html@answer-me-with-html
```

**DeepSeek Harness のプラグイン**（使用中のプロファイルに変更、同梱は `web`）：

```bash
dsh plugin --profile web add github:QingYunA/answer-me-with-html
```

**手動コピー**（Codex `~/.codex/skills/`、Cursor `~/.cursor/skills/`、OpenCode `~/.config/opencode/skill/`）：

```bash
git clone --depth 1 https://github.com/QingYunA/answer-me-with-html.git /tmp/answer-me-with-html
cp -R /tmp/answer-me-with-html/skills/answer-me-with-html ~/.claude/skills/answer-me-with-html
```

</details>

### 常時モード（おすすめ）

既定では難しい質問のときだけページを作ります。常時モードを有効にすると、結論・計画・レビューのたびに 2〜4 パネルの小さなページを静かに添付します（ブラウザーは開きません）。古いページは `am clean` で整理できます。

<details>
<summary><code>CLAUDE.md</code> や <code>AGENTS.md</code> に貼るルール</summary>

> Turn on always-on mode for Answer me with HTML: add a global rule — "[answer-me-with-html always-on] Whenever a reply gives a conclusion, summary, plan, comparison, review or explanation, even a short one, also make a page with the answer-me-with-html skill (2 to 4 panels for routine answers), render it with --no-open before you write the reply, and end the reply with the page link in the format SKILL.md specifies for your host. Skip casual chat, one- or two-sentence replies with no conclusion, pure command output, and requests for plain text. An internal report to another agent is not a user reply: return the findings and evidence the parent asked for, and make no page unless the task explicitly asks for one."

ルールを削除すればオフになります。頻度を下げたい場合は[控えめにする方法](docs/reference.md#less-proactive)をご覧ください。

</details>

## できること

- **図とグラフ：** `sheet` ボード、`flow`、`sequence`、`state`、`er`、`class`、`api`、棒・折れ線・円グラフの `chart` をすべてコードで自動配置。SVG 座標の推測は不要です。
- **インタラクティブ閲覧：** `explorer` で階層を掘り下げ、`steps` で図とコード行を連動表示、構造差分では `Before / Changes / After` を切り替えられます。
- **ページ上で回答：** プレビュー付きの `ask cards` やブロック単位の `Remark` をまとめて `Reply` で返信可能。`src=` `lines=` で実コードも引用できます。
- **単一ファイル・オフライン：** CDN や外部フォントはゼロ。`am patch` で 1 パネルだけ更新、`am export` で PNG/PDF 出力、`am serve --tailscale` でスマホ表示もできます。

<details>
<summary>全 16 コンポーネント一覧</summary>

| コンポーネント | 用途 |
| :--- | :--- |
| `flow` | 構成図、呼び出し経路、分岐、グループ、データベース |
| `state` | 初期・終了・自己遷移を含む状態遷移図 |
| `er` | エンティティ、PK / FK / UK 列、カラスの足の関係線 |
| `class` | UML クラス、インターフェース、属性、メソッド、関連 |
| `api` | HTTP / RPC 契約と複数エンドポイントの差分 |
| `sequence` | 複数アクター間の時系列メッセージ |
| `tree` | ディレクトリ、モジュール、分類体系 |
| `timeline` | 歴史、リリース、フェーズ |
| `limits` | 上限値と現在値の比較 |
| `chart` | 複数系列・強調行に対応した棒・折れ線・円グラフ |
| `annot` | 文の語ごとの注釈 |
| `kv` | メタデータや図面の表題欄 |
| `callout` | 結論、ヒント、警告 |
| `ask` | ページ上で選ぶ意思決定（プレビューカード対応） |
| `steps` | 図とコード、または手順解説のステップ連動 |
| コードと表 | 実コード引用（`src=` `lines=`）、`ok` / `no` / `warn` バッジ、`{table sort filter}` |

詳細な構文は `am help <component>` または[リファレンス](docs/reference.md)をご覧ください。

</details>

3 つの組み込みテーマ（`blueprint`、`shadcn`、`paper`）は内容に応じて自動選択され、ライト/ダークを切り替えられます。追加テーマは[テーマカタログ](https://answer-me-with-html.com/themes/)にあります。

<p align="center">
  <img src="docs/images/themes-builtin.png" alt="同じ TCP ハンドシェイクページを 3 つの組み込みライトテーマ（blueprint、shadcn、paper）で描画した比較" width="100%">
</p>

## HTML を直接頼めばいいのでは？

モデルが HTML を手書きすると、出力の約 79% が SVG 座標・CSS・タグで、本文は 21% にすぎません。このスキルではモデルが短い Markdown の下書きだけを書き、CLI（`marked` + `@dagrejs/dagre`）がレイアウトと描画を担います。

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

| （3 トピック × 3 回中央値、Claude Sonnet 5.5） | HTML を直接頼む | Answer me with HTML | |
| :--- | ---: | ---: | :--- |
| 出力トークン | 4,893 | **612** | **8 分の 1** |
| 時間 | 31 s | **12 s** | **2.6 倍速い** |

トークン数は [bench/corpus/tokens.json](bench/corpus/tokens.json) に保存されており、`node bench/corpus.mjs` で再現できます。コスト内訳や解説動画の結果（約 18 分の 1、12 倍速）は [bench/README.md](bench/README.md) にあります。

## 解説動画

「TCP ハンドシェイクの 3b1b 風動画を作って」と頼むだけです。各拍にナレーションを 1 行添えると、`am video` が `[Node]` へのカメラ追従、チャプター、倍速、ブラウザー内書き出し対応のオフラインプレーヤーを生成します（CLI は `--mp4` / `--webm` 対応）。詳細は [docs/video.md](docs/video.md) をご覧ください。

````markdown
## Both sides wait
```sequence
Client -> Server: SYN
Server -> Client: SYN-ACK
```
> The client sends a SYN to ask for a connection.
> The [Server] answers with a SYN-ACK.
````

<p align="center"><img src="docs/images/video-en.png" alt="blueprint スタイルで生成された解説動画の 4 フレーム" width="820"></p>

## ドキュメント

| 項目 | 内容 | リンク |
| :--- | :--- | :--- |
| 設定・更新・整理 | 全設定項目、スラッシュコマンド、更新、古いページの削除 | [settings](docs/reference.md#settings) · [cleanup](docs/reference.md#updating-and-cleaning-up) |
| STE 執筆チェック | 文長、平易な語、受動態の検査と厳格モード | [writing check](docs/reference.md#writing-check) |
| 他ツールとの比較 | Archify や GenUI プラグインとの違い | [docs/compare.md](docs/compare.md) |
| 動画ガイド | TTS 設定、`--audio-map`、`--voice cmd`、書き出し | [docs/video.md](docs/video.md) |
| 開発 | `npm test`、`npm run build`、スナップショット、PR 規約 | [CONTRIBUTING.md](CONTRIBUTING.md) |

## コミュニティ

- [Discord](https://discord.gg/sYQuRRZNzQ) · QQ グループ：`1127099407` · [LINUX DO](https://linux.do) · [AtomGit](https://atomgit.com/weixin_43367137/answer-me-with-html) · [GitHub issue](https://github.com/QingYunA/answer-me-with-html/issues)

## Star History

<a href="https://star-history.com/#QingYunA/answer-me-with-html&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
  </picture>
</a>

## ライセンス

[MIT](LICENSE)。テーマに埋め込める Bangers フォントは [SIL Open Font License 1.1](skills/answer-me-with-html/licenses/OFL-Bangers.txt) です。
