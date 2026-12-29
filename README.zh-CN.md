<p align="center">
  <img src="docs/logo.svg" width="64" height="64" alt="Answer me with HTML logo">
</p>

<h1 align="center">Answer me with HTML</h1>

<p align="center">
  <b>一个 Agent Skill：遇到复杂问题，Agent 不再甩给你一堵文字墙，而是给你一页能看懂的 HTML。<br>模型要写的 token，只有它直接手写 HTML 的约 1/8。</b>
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
  <a href="https://answer-me-with-html.com/zh/"><b>官网</b></a> · <a href="#安装">安装</a> · <a href="#你会得到什么">功能</a> · <a href="#解释视频">视频</a> · <a href="#高频模式推荐">高频模式</a> · <a href="docs/reference.zh-CN.md">参考文档</a> · <a href="README.md">English</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <img src="docs/images/hero-showcase-zh.png" alt="blueprint 浅色风格下的 8 个常用组件：流程图、时序图、数据模型、状态机、柱状图、接口变更、步骤与代码对照、带方案流程图预览的选项卡片" width="100%">
</p>

装好后像平时一样提问就行。Agent 只写一份简短的 Markdown 稿件，自带的 CLI 大约 50 毫秒就能排出一页离线可看的 HTML：

https://github.com/user-attachments/assets/1f13b1fe-70a9-4c39-8530-b12e553e17ea

<p align="center"><sub>24 秒演示，打开声音可以听到配乐。</sub></p>

## 安装

需要 [Node.js](https://nodejs.org/) 20 或更高版本。不需要 `npm install`，CLI 已经打包在 skill 里。

**让 Agent 帮你装（推荐）：** 把下面这句话粘贴给 Claude Code、Codex、Cursor、OpenCode 或其他 Agent：

> 帮我安装 Answer me with HTML：读 https://raw.githubusercontent.com/QingYunA/answer-me-with-html/main/INSTALL.md，照着做。

[INSTALL.md](INSTALL.md) 会自动识别宿主、保留已有安装、用 TCP 三次握手页面验证后汇报一次。

**或者一条命令安装**（基于 [vercel-labs/skills](https://github.com/vercel-labs/skills)，支持 70 多种 Agent）：

```bash
npx skills add QingYunA/answer-me-with-html
```

<details>
<summary>其他安装方式（Claude Code 插件、DeepSeek Harness、手动复制）</summary>

**Claude Code 插件：**

```
/plugin marketplace add QingYunA/answer-me-with-html
/plugin install answer-me-with-html@answer-me-with-html
```

**DeepSeek Harness 插件**（换成你在用的 profile，自带的是 `web`）：

```bash
dsh plugin --profile web add github:QingYunA/answer-me-with-html
```

**手动复制**（Codex `~/.codex/skills/`，Cursor `~/.cursor/skills/`，OpenCode `~/.config/opencode/skill/`）：

```bash
git clone --depth 1 https://github.com/QingYunA/answer-me-with-html.git /tmp/answer-me-with-html
cp -R /tmp/answer-me-with-html/skills/answer-me-with-html ~/.claude/skills/answer-me-with-html
```

</details>

### 高频模式（推荐）

默认只在复杂问题时出页面。打开高频模式后，只要这一轮给出了结论、方案或评审，Agent 就会顺手附一页 2～4 个面板的小页面，只生成不弹窗，不会打断你。旧页面随时用 `am clean` 清理。

<details>
<summary>粘贴到 <code>CLAUDE.md</code> 或 <code>AGENTS.md</code> 的规则</summary>

> 帮我打开 Answer me with HTML 的高频模式：在你的全局规则文件里加一条规则——"[answer-me-with-html always-on] 只要回复里给出了结论、总结、方案、对比、评审或讲解，就同时用 answer-me-with-html skill 生成一页 HTML（日常结论用 2～4 个面板），先渲染页面，再写文字回复，回复最后按 SKILL.md 对当前宿主的要求附上页面链接，不要先写文字再渲染。哪怕回答很短也要出，不要因为答案不长就跳过。渲染时加 --no-open，不要弹出浏览器。闲聊、没有结论的一两句话、纯命令输出、我要求纯文本时除外。另外，子 Agent 向父 Agent 汇报属于内部材料，不是给用户的回复：按父 Agent 的要求返回完整结论与证据，除了任务明确要求出页面，否则不要生成页面。"

删掉这条规则即可关闭；想减少触发频率见[少一点主动](docs/reference.zh-CN.md#少一点主动)。

</details>

## 你会得到什么

- **常用图与图表：** `sheet` 面板、`flow` 流程图、`sequence` 时序图、`state` 状态机、`er` 数据模型、`class` 类图、`api` 接口文档，以及柱状/折线/饼图 `chart`，位置全由代码算好，不靠模型猜坐标。
- **看细节、对代码、看改动：** 用 `explorer` 点开看下一层内容，用 `steps` 把图和代码行对应起来，在变更视图里直接切 `改前 / 变更 / 改后`。
- **直接在页面上选和批注：** 用 `ask cards` 带图做选择，在任意面板留 `Remark` 批注，点一下 `Reply` 汇总发回给 Agent；代码块支持 `src=` `lines=` 直接读本地文件。
- **单文件，离线就能打开：** 不依赖 CDN 和外部字体。`am patch` 只改单个面板，`am export` 导出 PNG/PDF，`am serve --tailscale` 手机也能看。

<details>
<summary>查看全部 16 个内置组件</summary>

| 组件 | 适合什么 |
| :--- | :--- |
| `flow` | 架构、调用链、决策分支、分组与数据库 |
| `state` | 状态机：初始状态、结束状态与自迁移 |
| `er` | 数据模型：PK / FK / UK 字段与鸦爪式关系 |
| `class` | UML 类图：接口、属性、方法与关系 |
| `api` | HTTP / RPC 接口契约与多接口变更 diff |
| `sequence` | 多方按时间顺序来回发消息 |
| `tree` | 目录、模块与分类体系 |
| `timeline` | 历史、版本与阶段 |
| `limits` | 当前值和上限对比 |
| `chart` | 多系列柱状图、折线图或饼图（支持高亮行） |
| `annot` | 逐词点评一句话 |
| `kv` | 元信息与图纸标题栏 |
| `callout` | 结论、提示与警告 |
| `ask` | 在页面上做的决定（可选预览卡片） |
| `steps` | 把图和代码行对应起来，或按步骤讲解 |
| 代码与表格 | 引用真实代码（`src=` `lines=`）、`ok` / `no` / `warn` 徽章、`{table sort filter}` 排序筛选 |

完整语法运行 `am help <组件名>`，或查看[参考文档](docs/reference.zh-CN.md)。

</details>

三套内置主题（`blueprint`、`shadcn`、`paper`）会按内容自动选择，页面右上角随时切换主题与亮暗模式，也支持从[主题库](https://answer-me-with-html.com/zh/themes/)按需添加：

<p align="center">
  <img src="docs/images/themes-builtin-zh.png" alt="同一个 TCP 握手页面在三套内置浅色主题下的效果：blueprint 图纸风、shadcn 卡片风、paper 纸张风" width="100%">
</p>

## 为什么不直接让 AI 输出 HTML？

模型直接手写 HTML 时，约 79% 的 token 都花在 SVG 坐标、CSS 和标签上，正文只占 21%。用这个 skill，模型只写简短的 Markdown 稿件，剩下的排版和画图交给 CLI（`marked` + `@dagrejs/dagre`）：

````markdown
---
title: TCP 三次握手与四次挥手
---
## A 三次握手
```sequence num
客户端 -> 服务器: SYN, seq=x
服务器 -> 客户端: SYN+ACK, seq=y, ack=x+1
客户端 -> 服务器: ACK, ack=y+1
```
````

| （3 题 × 3 次中位数，Claude Sonnet 5.5） | 直接要 HTML | Answer me with HTML | |
| :--- | ---: | ---: | :--- |
| 输出 token | 4,893 | **612** | **少 8×** |
| 耗时 | 31 秒 | **12 秒** | **快 2.6×** |

token 数据保存在 [bench/corpus/tokens.json](bench/corpus/tokens.json)（运行 `node bench/corpus.mjs` 可复现）；整体花费分布及解释视频实测（输出 token 少约 18×、快约 12×）见 [bench/README.md](bench/README.md)。

## 解释视频

说一句“给 TCP 握手做个 3b1b 风格的视频”就行。稿件只需每拍多写一行旁白，`am video` 就会生成离线播放页：镜头跟随 `[节点名]`，带章节栏、倍速与浏览器直出导出（CLI 支持 `--mp4` / `--webm`）。详情见 [docs/video.zh-CN.md](docs/video.zh-CN.md)。

````markdown
## 两端都在等待
```sequence
Client -> Server: SYN
Server -> Client: SYN-ACK
```
> 先是客户端开口，发一个 SYN，意思是"我想跟你建个连接"。
> [Server] 听到了，回一个 SYN-ACK。
````

<p align="center"><img src="docs/images/video-zh.png" alt="blueprint 风格解释视频中的四帧" width="820"></p>

## 更多文档

| 主题 | 内容 | 链接 |
| :--- | :--- | :--- |
| 配置、更新与清理 | 全部配置项、斜杠命令、手动更新与清理旧页面 | [配置](docs/reference.zh-CN.md#配置) · [更新与清理](docs/reference.zh-CN.md#更新与清理) |
| STE 写作检查 | 句长、常用词、被动语态检查与严格模式 | [写作检查](docs/reference.zh-CN.md#写作检查) |
| 方案对比 | 和 Archify、GenUI 插件有什么不同 | [docs/compare.zh-CN.md](docs/compare.zh-CN.md) |
| 视频详版指南 | 配音方式、`--audio-map`、`--voice cmd` 与导出 | [docs/video.zh-CN.md](docs/video.zh-CN.md) |
| 开发与贡献 | `npm test`、`npm run build`、快照比对与 PR 约定 | [CONTRIBUTING.md](CONTRIBUTING.md) |

## 社区

- [Discord](https://discord.gg/sYQuRRZNzQ) · QQ 群：`1127099407` · [LINUX DO](https://linux.do) · [AtomGit](https://atomgit.com/weixin_43367137/answer-me-with-html) · [GitHub issue](https://github.com/QingYunA/answer-me-with-html/issues)

## Star 历史

<a href="https://star-history.com/#QingYunA/answer-me-with-html&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=QingYunA/answer-me-with-html&type=Date" />
  </picture>
</a>

## License

[MIT](LICENSE)。主题可以内嵌的 Bangers 字体使用 [SIL Open Font License 1.1](skills/answer-me-with-html/licenses/OFL-Bangers.txt)。
