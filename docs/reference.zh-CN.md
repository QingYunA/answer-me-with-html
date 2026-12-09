# 参考

[English](reference.md)

## 稿件格式

````markdown
---
template: sheet        # sheet 是多面板网格（默认），doc 是单栏长文加大纲条
theme: auto            # auto（默认）：长文用 paper，有图表用 blueprint；也可写 blueprint、shadcn、paper 或你自己的主题
title: 页面标题
subtitle: 一句话说明
file: tcp-handshake    # 文件名；标题里没有或只有很少 ASCII 字母时使用（见输出）
cols: 3                # sheet 的列数（整数）
outline: right         # doc 且有 3 个及以上章节时，大纲条在正文的哪一侧：left 或 right（默认 right）
source: RFC 9293       # 其他任意字段会显示在标题下方，值是带字母的十六进制颜色（如 #1d4ed8）的除外：草稿用 theme: 选颜色
---
导语，写一两句核心结论。

## A 面板标题 {span=2 meta="右上角的小字"}
这里写普通 Markdown，段落、列表、表格都行。

```flow LR
A -> B: 标签
```
````

- 每个 `## ` 开头的标题是一个面板。面板编号可以不写，会自动补上：前 26 个是 A 到 Z，再往后是 `P27`、`P28` 这样。自己写的编号必须唯一，而且和自动序列给的是同一套编号：`## P27 标题` 声明的就是 `P27`，后面的面板不会再自动拿到 `P27`。
- `span=2` 让面板占两列，`rows=2` 让面板占两行，`bare` 会去掉面板的标题栏。`span` 和 `rows` 必须是整数，写成 `span=2.5` 这样的小数会报错。`span` 只是提示：页面会按内容调整每个面板的大小，宽表格和宽图不需要写 `span`。只有想让某个面板更突出时才写 `span`。`rows` 只对普通网格生效（关闭 JavaScript、打印和窄屏时）；浏览器里的对齐排版会忽略它。
- 组件也可以写成 VitePress、Docusaurus 那样的 `:::名称 参数` … `:::` 块，效果和围栏代码块完全一样，只认组件名称；`:::note` 和单独的 `:::` 仍按普通文字处理（`:::名称` 块的名称不是组件时，`am render` 会给出警告），块在冒号数不少于开头的那一行结束。
- 在 Markdown 表格后紧接着写 `{table sort}`，读者就能点击表头排序，再点一次反向排序。右对齐的列，以及每个单元格都是数字或有效 ISO 日期的列，按值排序；其他列按文字排序。数字可以用逗号作千位分隔符，也可以带 `$` 前缀或 `%` 后缀，例如 `1,200`、`$900` 和 `12%`。按值排序的列里，可解析的值排在其他文字之前，数字按数值排序（包括大于 2^53 的整数），相同值保持原有行顺序；`2024-02-31` 这样不存在的日期按文字处理。`{table filter}` 增加一个不区分大小写的全文筛选框，`{table sort filter}` 同时开启两项。控件支持键盘操作，在打印和 PNG/PDF 导出时隐藏；没有 JavaScript 时不显示控件，但完整表格仍会渲染。不写属性的表格保持静态。
- 组件覆盖不到的情况，可以用 ```` ```html ```` 或 ```` ```svg ```` 直接嵌入原始代码。页面带有内容安全策略（Content-Security-Policy），代码块里的脚本和内联事件处理器不会运行，也不会从网络加载任何内容。`html` 或 `svg` 块里有 `<script>` 时，`am render` 还会给出带稿件行号的警告。
- `flow` 图里的某条边会穿过别的节点，或穿过另一条边的标签时，`am render` 也会给出带稿件行号的警告和改法（通常是换个方向，如 ```` ```flow TB ````，或把图拆开）；页面仍会写出。
- `flow` 节点可以带副标题，即名称下面更小的第二行：`Storefront | web app`。分隔符是一个空格、一个竖线和一个空格；它前面的文字是名称，后面的行、`group` 和 `steps` 只写名称。之后再出现这个节点时可以省略副标题；同一个节点出现第二个不同的副标题时，`am render` 给出带稿件行号的警告，保留第一个。要写字面的竖线，写 `\|`。`A <-> B` 画一条两端都有箭头的边，和 `->` 一样可以带标签、变更标记、链式写法和一对多；排版时按 `A -> B` 处理。
- `<host>` 这样的占位符会按文字显示。句子里只保留行内标签（`b`、`kbd`、`sup`、`a`、`span`、`br`、`img` 等），会破坏页面的标签（`script`、`style`、`iframe` 等）也按文字显示。原始标记请放进 `html` 或 `svg` 代码块，代码请放进反引号。渲染时会列出被改动的每个标签。
- 有 3 个及以上面板的 `doc` 页面带一条大纲条：每个章节一小段刻度，在正文一侧，侧边由 `outline:` 指定（`left` 或 `right`，默认 `right`；从右到左的页面里左右镜像）。悬停或聚焦刻度显示该章节标题；在大纲条上停留片刻，或点击、轻点它，展开完整列表；滚动时标出当前章节。方向键在列表中移动，Esc 关闭。没有 JavaScript 时列表仍能展开、链接仍能跳转。打印时隐藏大纲条。

每个组件的完整写法：`am help <组件名>`。

## 类图与接口定义

代码结构使用 `class`，数据库实体使用 `er`，HTTP / RPC 接口使用 `api`。完整示例见 [contracts.md](../examples/contracts.md)。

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

- 在行首声明 `class`、`interface`、`abstract` 或 `enum`。只写名称时表示普通类；名称前的 `*` 表示高亮。
- 缩进属性和方法。可见性、类型和签名按原文显示。去掉可见性标记后，以 `名称(` 开头的成员放在方法分区；属性类型中的括号不表示方法。
- 关系支持 `--|>` 继承、`..|>` 实现、`*--` 组合、`o--` 聚合、`-->` 关联、`..>` 依赖和 `--` 普通关联。箭头在右端，菱形在左端；可用 `: 标签` 标注连线。
- 关系两端都必须声明。支持自关联和平行连线。方向为 `TB`（默认）、`LR`、`BT` 或 `RL`。

````markdown
```api
GET /users/{id}
path
  id string required | 用户 ID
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

- 每个 `api` 块可以定义同一需求涉及的多个接口，在行首开始下一个接口。HTTP 使用大写方法和 `/路径`；RPC 使用 `RPC` 和服务方法名。
- 分区支持 `path`、`query`、`headers`、`request [类型]` 和 `response 状态 [类型]`。RPC 使用 `request` 和 `response`。HTTP 响应状态码为 100 至 599；RPC 支持状态名。响应可以省略字段，表示空响应体。
- 缩进字段，格式为 `名称 类型 [required|optional] | 说明`。类型、嵌套字段路径和说明按纯文本显示。必填性列直接显示“必填”或“可选”。未声明的字段显示短横线；整张表均未声明时省略此列。
- 类型中的竖线写成 `\|`。例如 `email string \| null optional | 联系方式` 表示联合类型 `string | null`；第一个未转义的 `|` 开始说明。
- 标签跟随页面语言。类图复用现有主题、缩放和图示查看器；接口字段使用语义表格。两种组件都支持离线页面。
- 组件只展示定义，不发送请求，也不导入 OpenAPI 或 protobuf 文件。类图中的 `+` / `-` 表示可见性，不表示变更标记。

同一需求涉及多个接口时，可以在接口、分区或缩进字段前加 `+`、`-`、`~` 和空格：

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

一个「改前 / 变更 / 改后」开关控制块内所有接口。改前隐藏新增接口、分区和字段；改后隐藏已删除的内容。未变更内容在两个视图中都保留。隐藏内容不占空白。新增或删除父项时，子项继承标记，冲突标记会报错。`~` 只标记当前项，不传给子项。计数包含继承的标记。要展示准确旧值和新值，请用 `-` 写旧定义，用 `+` 写新定义；单独的 `~` 无法还原旧值。路径、类型、必填状态和响应状态码都使用同一规则。

完整语法：`am help class`、`am help er`、`am help api`。

## 在页面上回复

每个页面都有**回复**按钮。读者可以在任意面板上写评论（面板标题栏里的气泡按钮），然后把一段 Markdown 回复复制给 Agent。刷新页面后，选择和评论都还在。读者作答、评论或标注后，页面底部会出现一条栏，显示各项数量，一键复制回复；回复面板默认显示渲染后的回复，将被复制的 Markdown 折叠在下方。

工具栏还有一个**导出**按钮，点开是一个小菜单。**复制为图片**把整页画成 PNG 放进系统剪贴板；**下载 PNG** 保存同一张 PNG，文件名取自页面标题；**保存为 PDF** 打开浏览器的打印对话框（工具栏和菜单不会被打印）。Chromium（包括嵌在应用里的 Chromium：Electron、WebView2）和 Firefox 能画出页面；在 Safari 等浏览器里，两个图片项仍可用，但会提示效果不保证。某一项做不到时，会在菜单里那一项的第二行写明原因：复制为图片需要安全上下文（本地文件、`localhost` 或 HTTPS）、剪贴板 API，以及允许写剪贴板的预览环境；下载 PNG 和保存为 PDF 不依赖剪贴板。复制被拒绝时会提示失败，不会改为下载。在终端里可以用 `am export --png` 和 `am export --pdf` 做同样的事。

**标注**按钮打开后，读者可以点击段落、列表项、引用、代码块、表格或 $$ 公式块，选一个类型（建议、保留、疑问、关注），也可以写一句批注。标注显示在该块上，刷新后仍在，并在回复的“标注”一节里带上该块开头的引文返回。页面标题和面板标题不能标注，请用面板评论。

标注模式打开时，`Tab` 也能逐个选中每个块，按 `Enter` 或空格打开它的弹窗。弹窗可以只用键盘操作。类型按钮带编号：按 `1`–`4` 选一个类型，焦点随后移到批注框（在批注框里，数字就是普通文字）。选好类型前，保存按钮不可用，弹窗会提示。`Ctrl` / `⌘` + `Enter` 保存。不保存就关闭弹窗（`Esc` 或点击弹窗外）时，类型和批注会作为该块的草稿保留，直到刷新页面；**清除全部标注**也会清掉草稿。

需要读者做决定时，在受影响的面板里写一个 `ask` 块：

````markdown
```ask
用哪个缓存？
* Redis | 重启后数据还在
- Memcached | 更简单，不落盘
```
````

- 第一行是问题。每个选项以 `*`（建议项，带标签；所有选项开始时都不选中）或 `-` 开头，写 2 到 6 个选项。
- 单选必须有且只有一个 `*`。`ask multi` 允许多选，`*` 标出建议的选项，它们开始时也不勾选。
- 选项可以带一个预览：在选项下缩进写一个 `:::` 块。块里可以是除 `steps` 以外的任何组件，也可以是 `html` 或 `svg`；只有图片能帮上忙时才加。`ask cards` 把选项排成网格，每个预览成为卡片的画布。
- 回复会写明每个决定是读者改过的、确认了建议，还是没有作答。评论和标注的批注原文以 `>` 引用的形式返回。

完整写法：`am help ask`。

## 代码块

项目里已有的代码，直接引用文件，不用手抄：

````markdown
```ts src=server/routes.ts lines=18-30 hl=22
```
````

- 语言名不是组件名的 fence 都是代码块，带标题栏和复制按钮。
- `src=` 读取文件，`lines=18-30` 选出要显示的行，行号与文件一致。代码块里不写内容。路径从当前目录读取，只引用当前目录里的文件。
- `hl=22` 或 `hl=20-22,25` 高亮指定行。手写的代码用 `title="limits.ts · sketch"` 命名，用 `start=38` 让行号从 38 开始。
- 代码块超过 40 行会收到提醒，超过 200 行会报错。按惯例存放密钥的文件（`.env`、`*.pem`、`id_rsa`、`.ssh/`、`.git/` 等），以及任何位置含有疑似密钥或 token 的文件，都会被拒绝。规则与 html-plan 一致。
- 渲染结果会列出嵌入了哪些文件。页面会记住路径；`am patch` 会重新读取文件，文件已经移动时，就用页面里已有的那份。
- 正文里只写路径和行号的行内代码，如 `` `src/cli.js:42` `` 或 `` `src/cli.js:18-30` ``，表示引用该文件。正文、表格、callout、`tree` 的标签和说明、`timeline` 的标题和说明、`kv` 的值、`ask` 的问题和选项都算；图表里的文字（`flow`、`sequence`、`state` 等）会原样显示反引号，不检查。渲染时会在同一个目录里核对：文件不存在、行号超出文件末尾、或范围前大后小时，打印带稿件行号的 `refs` 警告（`L12 [ref] ...`）。有这类警告的页面和有代码警告的一样，不会自动打开。路径不存在时，只有它的第一级目录在当前目录里存在才算警告（例如 `src/` 存在而写了 `src/clii.js:4`）；其他项目的路径（`other-repo/x.py:3`）、当前目录之外的文件、密钥文件、`localhost:3000`、URL、绝对路径以及代码块里的内容都不检查。

要展示一处改动，在 `diff` fence 里贴上 unified diff，CLI 负责绘制：

````markdown
```diff file=src/code.js
@@ -60,3 +60,3 @@
 export function parseCodeArgs(args) {
-  const attrs = parseAttrs(args);
+  const attrs = parseAttrs(args, { diff: true });
   const opts = {};
```
````

- 以 `+` 开头的行是新增（绿色），`-` 是删除（红色），空格开头是上下文。`@@ -60,3 +60,3 @@` 开始一个 hunk：显示为一条细分隔行，并决定行号，旧行号和新行号各占一列。没有 `@@` 时，`start=N` 从 N 开始编号；两者都没有，就不显示行号。
- `file=` 写在标题栏里，语言标签取自它的扩展名；没有 `file=` 时，用 `+++ b/path` 那一行的路径。标题栏还会显示统计，例如 `+1 −1`。复制按钮按原样复制 diff。
- 一对 `-` 行和 `+` 行只差几个词时，改动的词会被标出：删掉的词加删除线，新增的词加底色。每个 `-` 行与其后那串 `+` 行中第一个尚未配对、且至少一半文字相同的行配对。行很长，或代码块里长行很多时，那一对行不做比较，按整行显示。长行会自动换行。
- `hl=` 用新文件一侧的行号。`diff --git`、`---`、`+++` 和 `\ No newline at end of file` 行可以保留，但不会显示。
- 不以 `+`、`-`、空格或 `@@` 开头的行会报错，`...` 这样的省略行也会报错：请拆成两个 hunk。hunk 的行数与 `@@` 头不符会收到提醒。`diff` 暂不支持 `src=`：请直接贴 diff。限制与其他代码块相同。

要把图和代码块连起来，把两者放进同一个面板，再加一个 `steps` 块：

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
Gateway 1: 请求进来。
Auth 2: 检查用户。
Service 3-4: 服务执行，再把结果返回。
```
````

- 每一步写成 `<项目> <行号或范围>: <说明>`。项目是 `flow` 节点、`state` 状态或 `tree` 条目的文字，写法与图里完全一致。行号是第一个冒号之前的最后一个数字或范围。第一个冒号就结束项目，所以项目里不能有冒号：要连接 `tree` 条目 `Part 1: Writing rules` 这样的文字，先把图里的条目改成不含冒号的写法。
- 行号就是代码块显示的行号：用 `src=` 和 `lines=` 时是文件自己的行号，否则从 `start=` 开始，再否则从 1 开始。被连接的代码块一定显示行号。
- 在页面上，点击图中的项目（或在项目上按 Enter、空格）会框出对应的代码行，在框上方显示说明，并标出该项目和它的连线。点击行号会选中覆盖该行的那一步；点击代码文字没有反应。图和代码上方有一条栏，带“上一步”“下一步”，显示“第 2 步，共 3 步”和一句简短提示；框出的代码行上方的说明以步骤编号和项目开头。方向键切换，Esc 取消选择。
- 块宽约 720px 以上时图和代码并排，按你写这两个块的先后排列，更窄时上下堆叠，图在上。长行会折行，代码不会横向滚动。
- 打印、PNG、PDF 和没有脚本时，没有栏也没有框。每一步的编号标在它的图项目上和它的第一行旁，图和代码下方有一张编号的步骤列表。
- 不写图时，这个块就是对代码的逐步讲解：项目只是步骤的名字。
- 面板里有图、没有代码块时，进入讲解模式，见下文。
- `am render` 会带稿件行号报告：项目不在图里或对应多个、同一个项目出现在两步里、项目以 `-` 结尾或图里的条目含冒号、范围超出代码或两个范围重叠、面板既没有代码块也没有图、或有多个代码块或图、出现第二个 `steps` 块、`steps` 块放在 `ask` 选项里、使用了 `diff` 块、以及暂不支持连接的图类型（第一版只连接 `flow`、`state` 和 `tree`）。

要不带代码，只用图来逐步讲解，就不写代码块，把每一步写成 `<项目>: <讲解>`：

````markdown
```flow LR
Order -> Pay -> Ship
```

```steps
Order: 顾客下单。
Pay: 收款。
Ship: 仓库发货。
```
````

- 项目是第一个冒号之前的全部文字，写法与图里完全一致，不带行号：项目可以以数字结尾（`Step 2: ...`）。讲解是行内 Markdown，可以为空。
- 图和一张编号的步骤列表组成一对，列表中每一项以粗体的 `n. 项目` 开头，后面是讲解；按你写图和 `steps` 块的先后排列。块宽约 720px 以上时并排，更窄时上下堆叠，图在上。
- 在页面上，列表一直显示。点击图中的项目或列表项（或在两者上按 Enter、空格），会标出该项目和它的连线，并把对应的列表项标为当前步；“上一步”“下一步”和方向键切换，Esc 取消。没有说明栏，因为列表就是讲解。
- 打印、PNG、PDF 和没有脚本时，每一步的编号标在图的项目上，编号列表在图旁边或下方，没有栏。
- 报错与上面的图相同。带行号写的步骤（`Item 3-4: ...`）会被当作项目 `Item 3-4`，于是提示它不是图里的项目，并说明这时步骤不带行号。面板既没有代码块也没有图会报错。

完整写法：`am help code`、`am help steps`。

## 图片

图表表达不了的内容，比如真实的界面，可以用已经存在的图片文件：

```markdown
![游戏的三种观战视角](/绝对路径/screenshot.png)
```

- 图片单独写一行。alt 文字会成为图注，所以要写这张图显示了什么。写作检查也会读它。
- 请用绝对路径。相对路径从稿件文件所在的目录读取；稿件来自 stdin 时，从当前目录读取。路径里有空格也可以。
- 支持 PNG、JPG、GIF、WebP、AVIF 和 SVG，单个文件不超过 5 MB。图片会嵌入页面，页面仍是一个能离线打开的文件。宽图会缩小到面板的宽度。点击图片，或让图片获得焦点后按 Enter / Space，可以打开大图。按 Esc 或点击即可关闭。带链接的图片点击后仍然打开链接。
- 远程图片不会加载：页面会拦截所有远程请求，`http(s)` 或 `//` 链接只会显示空白，渲染时也会给出警告。请先把图片存成文件，再写它的本地路径。`data:` URI 可以用。
- 页面会记住每张图片的路径。`am patch` 会重新从文件嵌入图片；文件已经移动时，就用页面里已有的那份。
- 本工具不生成图片。

完整写法：`am help image`。

## 公式

正文里的公式，把 LaTeX 写在美元符号之间：

```markdown
顶点权重：$w(v)=\prod_{u\prec v}N_u^{-1}$。

$$
\widehat g=\sum_{i=1}^{n} w_i\widehat A_i\nabla_\theta\log\pi_\theta(a_i\mid s_i)
$$
```

- `$…$` 是行内公式。独立公式是：单独一行 `$$`，后面几行写 TeX，再单独一行 `$$`；也可以写成一行 `$$ E = mc^2 $$`。独立公式里不能有空行。
- 生成页面时由 [Temml](https://temml.org) 排版，输出 MathML，所以页面不需要脚本，也不需要联网。有公式的页面会带上一个小的数学字体（约 9 KB）和相应样式；没有公式的页面不变。公式沿用正文的颜色，所以每个主题和模式都能用。
- 在从右到左的页面上，公式仍然从左到右排。
- 比面板宽的独立公式会在面板内横向滚动。行内公式在 Chrome 和 Firefox 里会在关系符或运算符（`=`、`+`）之后换行；Safari 不会换行。长公式请写成 `$$` 块。
- 不是公式的美元符号保持原样。开头的 `$` 后面是非空格；结尾的 `$` 前面是非空格、后面不是数字，所以 `$5 and $10` 和 `$5-$10` 保持原样。结尾的 `$` 后面是字母（A-Z、a-z）或 `_` 时也不算结尾，所以 `$PATH:$HOME` 保持原样；请写 `$n$-th`，不要写 `$n$th`。要写美元符号，用 `\$`。行内公式必须在一行内。
- 公式可用于段落、列表、表格、引用、标题、`callout`、`kv`、`ask`、`timeline` 和 `tree` 的文字。行内代码、代码块、图示（`flow`、`er`、`sequence` 等）和 `am video` 不支持公式。表格单元格里请写 `\vert x \vert`，不要写 `|x|`。
- Temml 读不懂的 TeX 不会让渲染失败：页面照常写出，公式以红色等宽的原始 TeX 显示（提示文字里有错误信息），渲染时会打印带稿件行号的警告，例如 `L12 [math] $\foo$ is shown as raw TeX: ...`。有公式警告的页面不会自动打开；改好 TeX 后用 `--replace` 重新渲染。
- `\ref`、`\eqref` 和 `\label` 需要页面里没有的脚本，会给出警告，且不显示内容。`\tag{1}` 可以在 `$$` 块里使用。
- 标注和回复引用公式时，写的是你稿件里的 TeX，连同 `$` 或 `$$`，例如 `Energy $E = mc^2$ holds`。
- 写作检查会跳过 TeX。

命令行里的写法：`am help format`。

## 图表

要比较的数字，写一个 `chart` 块。它按表格画出柱状图、折线图或饼图，不用手写 `svg` 块：

````markdown
```chart bar unit=ms
       | p50 | p95
* Redis     | 12  | 40
Memcached   | 9   | 31
Postgres    | 28  | 95
```
````

- 图表类型跟在 `chart` 后面：`bar` 画竖直柱状图，`bar horizontal` 画水平柱状图，`line` 每个系列画一条折线，`pie` 画环形图。每一行是一个标签，加上每个系列各一个数字，单元格之间用 `|` 隔开。
- 第一行如果各个值都不是数字，它就是系列名，标签单元格可以留空。一行里有多个数字时必须写这一行，读者才知道每种颜色是什么。不写这一行时，每行只有一个数字：一个系列，没有图例。`bar` 和 `line` 系列写 1 到 6 个。`bar` 最多 24 行，`line` 最多 60 个点。
- 数字是朴素的写法：可选的 `+` 或 `-`，数字，可选的小数点。`bar` 和 `line` 的负数画在零线下面。`bar` 的坐标轴永远从 0 开始，不会截断，并停在不小于最大值的第一个整齐刻度上。`line` 的坐标轴用整齐的刻度覆盖数据，可以从 0 以上开始，因为折线表示的是位置，不是长度；最小值不超过最大值的三分之一，或者数值碰到或跨过 0 时，它从 0 开始。
- `unit=` 原样加在坐标轴刻度和数值标签后面：`unit=%` 得到 `40%`，`unit=ms` 得到 `40ms`，`unit=" ms"` 得到 `40 ms`。面板标题就是图表标题，所以没有 `title=`。
- 标签前的 `*` 高亮这一行。`bar` 只有一个系列时它的柱子用强调色，有多个系列时保留各系列的颜色，其他柱子变成灰色。`line` 里这一行的点变大并显示数值，再画一条细的虚线参考竖线标出位置；折线保持原来的颜色，不会变灰。有多个系列时，这一行的数值排成一列放在参考线旁边，各用自己系列的颜色。`pie` 里这一块保持自己的颜色，其他块变成灰色。
- 有多个系列时图表带图例。最多 12 根柱子时，柱子上显示数值。竖直图里的长标签会先倾斜，再缩短。
- `line`：每一行是横轴上的一个位置，第一行在最左边。只有一个系列、最多 12 个点时，每个点都显示数值；点更多时只有高亮的那一行显示。点很多时，横轴标签会隔一个、两个或更多个显示一个，避免重叠。
- `pie`：每行只有一个数字，所以第一行最多给一个系列名。数值要大于等于 0，且至少有一个大于 0。最多写 6 块，每块对应一种系列颜色。各块从 12 点钟方向开始，按写的顺序顺时针排列。环形图旁边的列表给出每块的颜色、标签、数值和百分比。百分比取整；某一块小到取整会显示 0% 时，保留一位小数。总数写在环形图中间。写了 `unit=%` 时，数值本身就是占比：列表只显示标签和数值，表格没有占比列，环形图中间留空。
- 图表下面有一张默认折叠的表格，放着所有数字；`pie` 的表格还有一列占比。读屏软件可以读它，读者也可以从里面复制。它的标题跟随页面语言。
- 从右到左的页面会镜像图表：第一行在右边，水平柱子向左长，饼图逆时针排列、列表在左边。数字仍然从左到右。
- 系列颜色是主题变量（`--series-1` 到 `--series-6`，见[图表变量](#图表变量)）。没有图表的页面不带图表样式。
- 在 `am video` 的场景里，图表像 `limits` 一样逐行出现：`line` 每次加上各系列的一个点，`pie` 每次加上一块。
- 单元格个数不对、值不是数字、饼图里有负数或全是 0、超出上限，都会报错，并带上行号和正确的例子。

完整写法：`am help chart`。

## 不经过 Agent，直接用命令行

CLI 就是 skill 目录里的 `scripts/am.mjs`：

````bash
AM=skills/answer-me-with-html/scripts/am.mjs

node $AM render examples/tcp.md                  # 渲染并用浏览器打开
node $AM render notes.md -o out.html --no-open   # 指定输出位置，不自动打开
node $AM render notes.md --theme shadcn          # 这一次换主题
node $AM patch page.html --panel "为什么是三次" < panel.md   # 只换一个 ## 面板，覆盖原 HTML
node $AM lint notes.md                           # 只做写作检查
node $AM list                                    # 列出所有组件
node $AM config                                  # 查看配置

# 从 stdin 读取，Agent 就是这样调用的
node $AM render - <<'AM_EOF'
## A 一个面板
```flow
A -> B: 你好
```
AM_EOF
````

`am patch --panel` 按标题、字母 ID 或「ID 标题」找面板。稳定的定位键是显式字母 ID（`## B 标题`）：改了标题它也不变。没写显式 ID 的面板会分到下一个空闲字母，所以在它前面加减面板时，它的 ID 会变。要给面板改名，就 patch 这个面板，新草稿用新标题行开头，比如 `## B 新标题`；不需要 `--replace`。

页面重新渲染后，自动 ID 可能已经指向另一个面板。这时按字母 patch 会改错面板，而且没有警告：工具分不清这是改错了还是改名。要按字母 patch，先在草稿里给面板写显式字母。

页面默认保存在 `~/.answer-me-with-html/pages/`。环境变量 `AM_HOME` 可以改位置。会话不能写入该位置时（宿主沙箱只允许写工作区），不带 `-o` 的 `am render` 和 `am video` 会改为把页面存到系统临时目录里的私有文件夹（`answer-me-with-html-<uid>/pages/`，权限 0700；不是当前用户私有的文件夹会被拒绝使用），并给出提示；系统可能会清理该文件夹。`am clean` 和 `--replace` 同样覆盖这个文件夹，`am serve` 不覆盖。`am patch` 不会改位置。不带 `-o` 的页面和视频按与保存草稿相同的规则命名（见下文）：`<名称>-<时间>.html`，所以标题全是中文的草稿可以用 `file: tcp-handshake` 得到可读的文件名。`-o` 指定的是文件，不是文件夹；建议写成 `page.html`。明确指定不带扩展名的文件名仍可使用，CLI 会提示建议加上 `.html`。带 STE、代码或引用（refs）警告的页面不会自动在浏览器里打开（加 `--open` 仍可打开）。渲染失败时会一次列出草稿里的全部错误（按行号排序），不写页面。草稿来自 stdin（`am render -`）且有错误或警告时，会存成数据目录下的 `drafts/<名称>-<时间>.md`（名称取自草稿的 `file:` 字段；没有该字段、或其中没有 ASCII 字母和数字时取自标题：只保留小写 ASCII 字母和数字，其他字符连续出现时合成一个 `-`，最多 24 个字符，没有可用字符时用 `page`），输出里有 `draft: <路径>`；行号与该文件一致，只改被标出的行，再运行 `am render <路径>`。`drafts/` 里的草稿在无警告渲染后自动删除；以文件参数给出的草稿不会被复制。改好草稿后再渲染，运行 `am render … --replace <页面>`：新页面写好后会删掉上一版，所以每个回答在 `pages/` 里只留一份。默认文件夹只有你自己的用户能进入（权限 0700），共用主机上的其他用户读不到你的页面；已经存在的 `AM_HOME` 文件夹保持原有权限。

## 导出页面

`am export` 把渲染好的页面导出成 A4 PDF、PNG 切片，或者两者都要。发到聊天工具时，`.html` 文件只会显示成源码，图片和 PDF 才能直接看。

```bash
am export page.html --pdf page.pdf
am export page.html --png out/      # out/page-1.png、out/page-2.png……
am export page.html --pdf page.pdf --png out/
```

- `--pdf`：按页面自己的 `@media print` 规则印成 A4，保留背景色，不加页眉页脚。
- `--png`：用屏幕媒体、1200 CSS px 宽、2 倍像素（2400 px）渲染，隐藏工具栏、回复和批注按钮、新版本提示等交互部件，再切成每张不超过 1800 CSS px 高的切片。切口落在面板之间的空隙里；高过 1800 CSS px 的面板会按上限切开，文字可能分到两张 PNG 里。目录不存在时会创建。再次导出到同一目录时，会删掉这次没有重新写出的 `<页面名>-<n>.png`，页面变短后不会留下旧切片。其他文件、其他名字和其他扩展名都保留。切片本身就是输入页面，或者删不掉时，文件留在原地，命令会报告。同一页面不要同时往一个目录导出两次，否则一次的清理可能删掉另一次刚写出的切片。
- 两个参数至少要给一个。页面必须是已存在的 `.html` 文件。
- 需要 Chrome / Chromium / Edge 和 Node.js 22 或更新版本（内置 `WebSocket`），和 `am video --mp4` / `--webm` 一样；不在常见位置时用 `AM_CHROME` 指定。
- PDF 或 PNG 是图片：页面上的回复、批注、主题切换和 Before/After 切换在图片里都不能用。

## 语言

稿件的语言决定页面的 `lang` 属性、按钮和主题名的语言、字体，以及视频播放器的文字。可以在稿头用 `lang:` 指定。不写时，工具按正文的文字系统识别语言。

| `lang:` | `<html lang>` | 文案和字体 |
| :--- | :--- | :--- |
| `zh`、`zh-CN`、`zh-Hans` | 按你写的（单独的 `zh` 写成 `zh-CN`） | 简体中文 |
| `zh-Hant`、`zh-TW`、`zh-HK`、`zh-MO` | 按你写的 | 繁体中文，繁体字体排在前面 |
| `en`、`en-US` 等英文标签 | 按你写的 | 英文 |
| `ja`、`ja-JP` | 按你写的 | 日文，日文字体排在前面 |
| `he`、`he-IL` | 按你写的 | 希伯来文，希伯来文字体排在前面；页面从右到左 |
| 其他标签，如 `fr`、`ko` | 按你写的 | 英文文案 |

标签按你写的原样输出：`zh-tw` 和 `zh_TW` 都会写成 `zh-TW`。空值、`und` 或无效的值会被忽略，由正文决定。

从右到左书写的语言（`he`、`ar`、`fa`、`ur`、`yi`）还会得到 `<html dir="rtl">`。页面整体镜像：正文、面板、表格、大纲条（`left` 和 `right` 随之镜像）和工具栏都从右侧开始；`flow`、`state`、`er` 和 `sequence` 图按镜像绘制，第一个节点或参与者在右边，箭头指向左边；时间线、树和限制条也从右侧开始。代码块、diff 和行内代码保持从左到右；不含从右到左字母的文字片段（如路径 `src/`、标签开头的键 `lint:`、域名、带符号的数字）也保持从左到右，标点留在原来写的位置。希伯来文有自己的界面文案、常用稿头键（`author`、`date`、`source`、`version` 等）的希伯来文名称，以及“日.月.年”格式的生成日期；其他从右到左的语言使用英文文案。视频页（`am video`）遵循同一规则：标题块、各场景、字幕、和章节条都从右侧开始，整个控制栏（播放键、时钟、进度条、倍速和导出）则像常见播放器那样保持从左到右。导出的 MP4 和 WebM 带有镜像后的画面。

| 正文的文字 | 识别为 |
| :--- | :--- |
| 汉字 | `zh-CN`（简体）；只在繁体里出现的字比只在简体里出现的字多时，识别为 `zh-Hant` |
| 汉字加假名 | `ja` |
| 谚文 | `ko` |
| 西里尔、阿拉伯、希伯来、泰、希腊文字 | `ru`、`ar`、`he`、`th`、`el`（取该文字最常见的语言） |
| 拉丁字母 | `en` |

写英文以外的拉丁字母语言时，请显式声明语言。中文太短或太平淡、看不出繁体字时（两种写法共用的字什么都说明不了，会按简体处理），也请声明。需要精确语言时同样要声明：阿拉伯文字也用来写波斯语，西里尔文字也用来写乌克兰语。

打补丁（`am patch`）的页面会保留原来的语言，除非稿件里声明了语言。

图表里的文字按各自文字系统的单位换行：汉字、假名和全角字符一字一单位；用空格分词的文字按词换行；不用空格分词的文字（泰文、老文、高棉文、缅甸文）按词典分词，长句不会把节点撑宽。整行放不下的词会退回到按字形簇（grapheme）拆分，组合符号不会和基字符分开。在 `flow` 或 `state` 的节点或边标签里写字面量 `\n` 可以强制换行；强制换行后的每一行仍按宽度换行。分组标题保持原样，不参与换行。

写作检查按语言走。中文、英文和日文保持原有规则。其他语言只用语言中立的规则：句长（按词数计，中日文按字数计）和段长。不用空格分词的文字，按分词器找到的词计句长，和图表换行用的是同一份文字列表。

## 自定义主题

在 `~/.answer-me-with-html/themes/` 里放 JSON 文件，一个文件就是一个主题，文件名就是主题名：`themes/notes.json` 对应主题 `notes`。选择方式和内置主题相同：在稿件里写 `theme: notes`，或者用 `--theme notes`、`am config set theme notes`。Agent 写的稿件不变，所以自定义主题不会给每次回答增加成本。

```json
{
  "label": { "zh": "笔记", "en": "Notes", "ja": "ノート" },
  "tokens": {
    "common": { "--font-sans": "\"IBM Plex Sans\", \"Noto Sans CJK SC\"" },
    "light": { "--bg": "#f7f5ef", "--paper": "#fffdf8", "--ink": "#1f1d1a" },
    "dark": { "--bg": "#14130f", "--paper": "#1c1b17", "--ink": "#eeeae0" }
  },
  "css": "& .am-panel-head { letter-spacing: 0.01em; }"
}
```

- 亮色和暗色都要写全所有颜色变量。`am help theme` 会列出这些变量，并给出完整格式。
- 字体只能写本机已安装的字体。系统会自动加上默认字体作为回退，没装这些字体的读者也能正常阅读。
- `css` 里每条选择器都以 `&` 开头。`&` 代表主题的根节点，这样这些规则只在这个主题下生效。
- 页面字号跟随读者的 `scale` 设置。用 `var(--am-fs-*)`（页面文字尺寸）或 `calc(Npx * var(--am-scale, 1))`；工具栏保持自己的大小。
- `font`（可选）写本工具自带的字体名。每个带上这个主题的页面都会内嵌该字体，读者在工具栏切换过去就能看到，不需要联网；没有带这类主题的页面不会变大。目前只有 `bangers`（[Bangers](https://github.com/googlefonts/bangers)，SIL OFL 1.1）；在 `css` 里使用它的字体族，例如 `& .am-head h1 { font-family: "Bangers", Impact, sans-serif; }`。不认识这个字段的旧版本会忽略它，显示回退字体。视频页面不内嵌这个字体。
- `requires`（可选）写主题支持的最低版本，格式 `x.y.z`。版本更低时，这个主题会被跳过，并提示 `needs Answer me with HTML x.y.z or newer`；不认识这个字段的旧版本会忽略它。
- 文件要自成一体：不要写指向 `http:`、`https:` 或 `//` 的 `url()` 或 `image-set()`，不要 `@import`，不要 `@font-face`，也不要用反斜杠转义（转义可以绕过检查）。外链会在每次打开页面时发出请求，而页面要能离线使用。`am theme check` 会对这些情况给出警告，已有的主题仍然可用；主题库和 `am theme add` 会拒收它们。
- 每个页面都内嵌了内置主题和所有已安装的用户主题，工具栏的选择器里都能选到，所以换一台电脑也能打开。
- `am theme check notes` 会检查亮暗两套配色里缺少的变量、无效的颜色值和过低的对比度，对外部资源给出警告，并生成两页包含全部组件的样张。

`css` 可以选中的类名保持稳定：以后的版本会保留其中每一个，也不会再新增必填的颜色变量。

| 部分 | 类名 |
| :--- | :--- |
| 页面头部 | `.am-head`、`.am-head h1`、`.am-head-meta`、`.am-intro` |
| 面板 | `.am-panel`、`.am-panel--bare`、`.am-panel-head`、`.am-panel-head h2`、`.am-panel-id`、`.am-panel-meta`、`.am-panel-body` |
| 内容 | `.am-md`、`.am-callout`、`.am-callout--ok`、`.am-callout--warn`、`.am-callout--err`、`.am-callout-title`、`.am-kv` |
| 绘图框 | `.am-frame`、`.am-ruler` |
| 评论按钮 | `.am-comment-btn`、`.am-comment-btn--on` |

### 图表变量

主题可以用变量（而不是选择器）改变图表内部的样子：flow、state、sequence、er，tree 的方框，以及 chart 的柱子、折线和扇区。把它们写进 `tokens`，所有图表都会跟着变。这些变量全部可选：一个都不写的主题，图表和以前完全一样；旧版本会忽略它们。

| 部分 | 变量 | 默认值 |
| :--- | :--- | :--- |
| 节点（flow、state、er、tree 方框） | `--node-fill`、`--node-stroke`、`--node-width`、`--node-radius`、`--node-shadow`、`--node-text` | `--paper`、`--line`、`--bw`、3px（state：8px；tree 方框：`--radius`）、无、`--ink` |
| 高亮节点（`*`） | `--hi-fill`、`--hi-stroke`、`--hi-text` | `--accent-bg`、`--accent`、`--accent` |
| 连线与消息 | `--edge-color`、`--edge-width`、`--edge-label` | `--ink-2`、1.3、`--accent` |
| 时序图参与者（含 `== 分隔 ==` 的框） | `--actor-fill`、`--actor-stroke`、`--actor-text` | `--node-fill`、`--node-stroke`、`--node-text` |
| 时序图备注 | `--note-fill`、`--note-stroke`、`--note-width`、`--note-radius` | `--warn-bg`、`--warn`、1、2px |
| 分组框（flow） | `--cluster-fill`、`--cluster-stroke` | `--fill`、`--line-2` |
| 生命线 | `--lifeline-color` | `--ink-3` |
| 图表系列（`chart`） | `--series-1`、`--series-2`、`--series-3`、`--series-4`、`--series-5`、`--series-6` | 亮色：`#4e79a7`、`#f28e2b`、`#e15759`、`#76b7b2`、`#59a14f`、`#b07aa1`；暗色：`#7aa6d6`、`#f5a55a`、`#ef7f80`、`#8fd0cb`、`#7cc472`、`#c99bbd` |

- `--node-width`、`--edge-width`、`--node-radius`、`--note-width`、`--note-radius` 写数字或 `px`、`em` 值（单独的数字按 px 算）。`--node-radius` 也会圆角化参与者，不改变胶囊形和菱形。`--node-shadow` 写 `none` 或一个以上的 `drop-shadow(...)`，例如 `drop-shadow(3px 3px 0 #111111)`，参与者也会带这个阴影。其他写法算错误，主题会被跳过。
- 颜色可以是任何 CSS 颜色。亮色和暗色下，`am theme check` 会读下面这些配对，要求 4.5:1，而且只在主题设置了其中一边时才检查：`--node-fill` 上的 `--node-text`、`--hi-fill` 上的 `--hi-text`、`--actor-fill` 上的 `--actor-text`、`--note-fill` 上的 `--ink`、`--paper` 上的 `--edge-label`。暗色模式里没写的变量沿用亮色的值，所以两边都写。
- 系列颜色按图形读取，不按文字读取。当某个 `--series-N` 与 `--paper` 之间不到 3:1（亮色或暗色），`am theme check` 会给出警告，而且只在主题设置了这个变量时才检查。这是警告而不是错误，因为柱子上有数值，图例和数据表也写明了每个系列。一个都不写的主题用默认配色；其中有几种颜色（橙色和青色）在白色的 `--paper` 上低于 3:1。
- 变量的值和 `css` 一样要过外部资源检查：不要指向 `http:`、`https:` 或 `//` 的 `url()`、`image-set()`，也不要反斜杠。`am theme check` 会警告；主题库和 `am theme add` 会拒收。
- 图表里的字体族、字号、字重和字距没有变量。CLI 按无衬线字体测量图表文字，换字体会让文字溢出方框。
- 圆角需要 Safari 17.4 或更新版本；更旧的 Safari 画默认圆角。

### 主题库

[answer-me-with-html.com/zh/themes/](https://answer-me-with-html.com/zh/themes/) 展示现成的主题，每个都在浏览器里实时渲染亮色和暗色，并附上安装命令：`comic`、`manga` 和 `pop`，它们使用 Bangers 字体。主题库里的主题就是主题文件夹里的一个文件；装好之后，每个新页面的工具栏主题选择器里都会出现它。主题清单在 [/themes/index.json](https://answer-me-with-html.com/themes/index.json)（每个文件的名字、版本、大小和 sha256），文件本身在 [`marketplace/themes/`](../marketplace/themes)。想做一个主题并提交到主题库，让你的 agent 按 [/themes/make.md](https://answer-me-with-html.com/themes/make.md) 的步骤做；其他方式（网站编辑器、issue 表单或 PR）见 [CONTRIBUTING.md](../CONTRIBUTING.md#theme-catalog)。


#### 安装主题：`am theme add`

```bash
am theme add comic --use       # 下载、检查并保存主题，同时设为默认主题
am theme list [--remote]       # 内置主题，以及你的主题（带版本和来源）
am theme update [name]         # 更新来自主题库的主题
am theme remove <name>         # 删除一个主题文件
```

- `am theme add <name>` 读取主题库清单（`https://answer-me-with-html.com/themes/index.json`，或环境变量 `AM_CATALOG_URL` 指向的地址：只接受 https，或指向 `localhost`、`127.0.0.1`、`[::1]` 的 http，因为明文 http 下清单和文件可以被一起替换，sha256 就起不到作用；重定向到不符合这条规则的地址会被拒绝），从同一个地址下载 `themes/<name>.json`，并按清单核对大小和 sha256。随后做主题库 CI 的同一套检查：是有效的主题文件、没有对比度错误、没有外部资源。文件先写入临时文件再改名保存到 `~/.answer-me-with-html/themes/<name>.json`，中途中断不会留下半个文件。只接受主题库里的名字，不接受网址或路径。`requires` 高于当前版本的主题会被拒绝，并说明需要哪个版本。网络请求 8 秒超时。
- `--use` 同时设为默认主题，等同 `am config set theme <name>`，不会再问别的。不加时，装好的主题也已经出现在每个新页面的主题选择器里；之后可以用 `am config set theme <name>` 设为默认。
- 同名文件如果不是主题库给的那份，永远不会被覆盖，因为它可能是你自己的主题：命令会停下并提示 `--force`。完全相同的文件会提示已经安装。如果文件仍然和主题库给的一模一样，新版本会直接替换，不需要 `--force`。
- 每个主题的来源记在数据目录的 `state.json` 里（`catalogThemes`：名字、已安装文件的版本和 sha256）。主题文件夹里只放主题文件。没有记录的文件算你自己的（`local`）。
- `am theme list` 不联网。安装后被你改过的文件显示为 `catalog, edited`。加 `--remote` 会再读取主题库，标出有更新的主题和你还没有的主题。
- `am theme update` 更新每个来自主题库且安装后没改过的主题；你改过的文件会被跳过并给出提示（`am theme add <name> --force` 可替换）。`am theme update <name>` 只更新一个。
- `am theme remove <name>` 删除文件和它的记录（内置主题不能删）。如果它是默认主题，默认值会回到 `auto`。已经生成的页面外观不变，因为页面内嵌了生成时带的主题。
- 输出里只有主题名和版本号。主题库里的标签和描述是给网站看的，命令不会打印，所以主题库里的文字进不了 agent 的上下文。
- 0.5.3 之前的版本没有 `am theme add`：按主题库页面上的方式手动保存文件（`curl` 或 PowerShell）。

## 在远程机器上打开页面

如果 Agent 跑在远程机器或无界面的机器上，可以用 `am serve` 让你在自己的浏览器里通过 `http://` 打开它生成的页面。在那台机器的终端里运行，并保持运行：

````bash
am serve              # http://127.0.0.1:8765，Ctrl-C 停止；--port N 改端口（0 表示自动选一个空闲端口）
ssh -L 8765:127.0.0.1:8765 user@host   # 在你自己的电脑上运行，然后在浏览器里打开链接
am serve --lan        # 同时监听局域网（0.0.0.0），只在可信网络里使用
am serve --public-url https://pages.example.com   # 链接使用这个地址，用于已加上 TLS 的反向代理或隧道
am serve --tailscale  # 只监听 Tailscale 地址；tailnet 内的任何设备都能打开链接
````

- 运行期间，`am render`、`am patch` 和 `am video` 写入 `~/.answer-me-with-html/pages/` 或 `videos/` 的页面会多打印一行 `link:`，Agent 会把这个链接交给你，而不是 `file://` 链接。
- 在带内置浏览器面板的应用里（OpenAI Codex），Agent 还会在面板里打开这个链接，除非 `open` 设为 `off`。
- Claude 桌面应用的文件面板会把 `file://` 链接或文件卡片显示成 HTML 源码，它的浏览器面板也打不开 `file://` 页面。想看渲染后的页面，请用网页浏览器打开，或者运行 `am serve`，再在浏览器里打开 `link:` 链接。Agent 跑在远程机器上时，用上文的 SSH 隧道连到这个服务。
- 默认服务只监听 `127.0.0.1`，推荐通过 SSH 隧道访问。没有密码，也没有 TLS。
- `--lan` 让服务监听 `0.0.0.0`，也就是全部 IPv4 网卡，而不只是链接里的地址，同一网络里的其他电脑就能打开链接。它会打印所有局域网地址并给出警告，链接使用第一个地址：192.168.x.x 优先，其次 10.x.x.x，再其次 172.16-31.x.x。连接是明文 HTTP，链接里的令牌就是持有者凭证，同一网络里能看到流量或链接的人都能打开页面，所以只在有防火墙保护的可信网络里使用。
- `--public-url https://host` 用于你自己放在 `am serve` 前面、并已加上 TLS 的反向代理或隧道。它决定 `link:` 行开头的地址，以及服务接受的 `Host` 名称；它不会创建 TLS，也不会自己开放任何端口。只能给出 origin，不能带路径。不加 `--lan` 时服务仍只监听 `127.0.0.1`，所以代理必须和它在同一台机器上，并且要保留原始的 `Host` 头。
- `--tailscale` 只监听这台机器的 Tailscale IPv4 地址（不是 `0.0.0.0`，也不是 `127.0.0.1`），所以只有你 tailnet 里的设备能连上。链接以 MagicDNS 名称开头（`http://<机器名>.<tailnet>.ts.net:<端口>`），MagicDNS 关闭时用 Tailscale 地址。连接是明文 `http://`，但 tailnet 内的流量由 WireGuard 加密。它读取 `tailscale status --json`，不会改动任何 Tailscale 配置。需要 `tailscale` CLI 在 `PATH` 里（macOS 上也可以用 App 自带的 CLI），并且 Tailscale 已登录、正在运行。不能与 `--lan` 或 `--public-url` 同用。链接在重启后仍然有效：密钥保存在 `~/.answer-me-with-html/serve-secret`，所以手机上的书签不会失效；要让所有链接失效，先停掉服务，删除该文件，再重新启动。如果监听时报 "cannot assign requested address"（Tailscale 的 userspace-networking 模式没有网卡），tailnet 设备请用下面的 HTTPS 做法；`--lan` 只能让同一局域网的设备访问。
- `--secret-file <路径>` 把链接密钥存在文件里，而不是每次启动都新生成，所以链接在重启后仍然有效。文件内容是 64 个小写十六进制字符，只有你自己能读（权限 0600）；文件不存在时会自动创建。组或其他用户可读的文件会被 `am serve` 拒绝。
- 已开启 HTTPS 证书的 tailnet 上用 HTTPS：运行 `tailscale serve --bg 8765`，再运行 `am serve --public-url https://<机器名>.<tailnet>.ts.net`。`tailscale serve` 会原样传递 `.ts.net` 的 `Host`，这正是 `--public-url` 接受的名称。开启 HTTPS 会把你的机器名公布到证书透明度（Certificate Transparency）日志里（[详情](https://tailscale.com/kb/1153/enabling-https)）。`tailscale serve --https=443 off` 可以撤销。
- 在手机上，`http(s)` 链接里的 Reply 作答、评论和批注会边输入边存到服务端，所以浏览器丢弃的标签页再打开同一条链接时仍然能看到它们。只有服务端保留密钥（`--secret-file` 或 `--tailscale`）时，重启过的 `am serve` 才能找回它们：链接不变，而新的密钥会生成一条找不到旧记录的新链接。它们存在 `~/.answer-me-with-html/serve-state/`（每页一个文件，以页面 token 的哈希命名，只能通过该 token 读到）；页面重新渲染后不再恢复它们，旧记录会一直留到 `am clean` 把它删除。从 `file://` 打开的页面仍像以前一样存在浏览器的本地存储里。
- 不加这些参数时，服务只响应 `localhost`、`127.0.0.1` 和 `[::1]`，请求其他主机名或 IP 一律返回 404。不要把这个端口暴露到公网。
- 链接按页面区分：每个链接只带这一页的令牌，打不开别的页面；服务重启后所有旧链接失效，除非密钥存在文件里（`--tailscale`、`--secret-file`）。服务不列目录，只提供 `.html` 文件。
- 把链接当作这一页的密码：能连到这个端口、又拿到链接的人都能打开页面，包括同一台机器上的其他用户。不要把链接发给别人。
- 给隧道单独用一个本地端口。不要复用曾经打开过其他服务或其他主机页面的端口：那些页面可能在浏览器里为这个地址留下了 service worker，之后在这个端口上打开的页面它都能看到。
- 每个页面在浏览器里各自隔离，一个页面的脚本读不到其他页面。因此通过 `http://` 链接打开时，Reply 里的选择、评论和批注会边输入边存到服务端，关掉页面再打开同一条链接就能看到（见下面的 `am serve`）。
- 页面文件变了（比如 `am patch` 之后，或重新渲染到同一个文件），打开着的页面会自动刷新，并停在原来的滚动位置。如果你已经在页面上做了选择、写了批注或做了标注，页面不会自动刷新，而是显示「页面已更新 · 刷新」，让你先复制回复。这是服务在发送页面时加上的，文件本身不变：用 `file://` 打开的页面不会自动刷新。页面用自己链接里的令牌监听 `/e/<令牌>/<文件>`，这个连接只传「已变化」，不传页面内容。

## 更新与清理

**更新**：需要手动更新，但有新版本时会提醒你。工具每天在后台向 GitHub 查询一次最新版本号和这个版本的亮点，不上传任何内容，也不会拖慢你要的页面。有新版本时，下一次出页面会附一行提示，Agent 会问你要不要更新。过时期间生成的每个页面，工具栏最前面还会多一个「新版本」按钮，点开能看到新版本最多 3 条亮点（跟页面同一种语言）、更新命令和复制按钮。用 `am serve --lan` 或 `--public-url` 分享给别的设备时，`am serve` 会把按钮去掉；页面本身也不联网。关掉提醒：`/answer-me-with-html:config update_check off`。

| 安装方式 | 更新方法 |
| :--- | :--- |
| `npx skills add` | `npx skills update answer-me-with-html -y`，或直接对 Agent 说"更新一下 answer-me-with-html" |
| `git clone` + `npm link` | 在仓库目录运行 `git pull && npm install` |
| DeepSeek Harness 插件 | `dsh plugin --profile <profile> up <package>`；更新提示会自动填好 profile 和包名 |
| Claude Code 插件 | 终端运行 `claude plugin update answer-me-with-html@answer-me-with-html`（或在 `/plugin` → Installed 里点 Update now），再 `/reload-plugins`。想自动更新，就在 `/plugin` → Marketplaces 里给这个插件市场打开自动更新。第三方插件市场默认不自动更新 |

**清理**：页面、视频和配音缓存都存在 `~/.answer-me-with-html/`。目录超过 200 MB，或超过 20 MB 且 30 天没清理过，Agent 会问你要不要清理，每周最多问一次。没有你的同意，什么都不会删。

- `/answer-me-with-html:clean`（插件），或者直接说"清理一下页面"：先预演，再问你。
- `am clean`：删除 30 天前的页面、视频和存下的草稿，清空配音缓存。`--days N` 改天数，`--all` 删除全部页面、视频和草稿，`--dry-run` 只看不删。配置和主题始终保留。如果 `pages`、`videos` 或 `cache` 本身是软链接，会被跳过：`am clean` 不会碰链接指向的文件，用量统计和清理提示也不再计入。如果这些目录无法遍历（比如没有读权限），同样会被跳过：其中的文件不计入用量统计和清理提示，显示的大小可能低于实际占用，清理也不会删除它们。使用自定义 `pages_dir` 时，只会删除其中名为 `<slug>-<stamp>.html` 的页面文件，你的其他文件不会被删除。

**旧的高频模式插件。** 仓库里已经删掉它，但你本机的副本会一直注入提醒，直到你卸载。先执行 `/plugin uninstall answer-me-with-html-always@answer-me-with-html`，再按 [README](../README.zh-CN.md#高频模式推荐) 加上高频模式的规则。

## 配置

| 配置项 | 默认值 | 作用 |
| :--- | :--- | :--- |
| `open` | `on` | 生成后自动用浏览器打开。嫌弹窗打扰就关掉 |
| `theme` | `auto` | 默认主题：`auto`（长文用 paper，有图表用 blueprint）、`blueprint`、`shadcn`、`paper`，或你自己的主题 |
| `mode` | `auto` | 默认明暗：`auto`、`light` 或 `dark` |
| `style` | `80` | 写作检查：`off`、`80`（只提醒）或 `strict`（不达标不生成） |
| `scale` | `1` | 页面文字大小：0.8–1.5，步长 0.05。1.2 表示放大 20%；图表跟着变大。工具栏的 A− / A+ 也能调整；选择会记在这个浏览器里，并优先于这个设置，但在 `am serve` 下只在当前标签页内有效 |
| `pages_dir` | 空 | 生成页面的输出目录。留空表示数据目录下的 `pages/`；开头的 `~` 表示你的主目录，相对路径按数据目录解析。`am render`、`am theme check`、`--replace` 和 `am serve` 都会跟随它。`am clean` 只删除它生成的 `<slug>-<stamp>.html` 文件，你放在该目录里的其他文件不会被删 |
| `update_check` | `on` | 每天向 GitHub 查一次新版本并提醒你，不会自己更新 |
| `close_after_reply` | `off` | 复制回复后 3 秒关闭页面标签页，带倒计时和「保持打开」按钮。见下方说明 |
| `comments_open` | `off` | 新生成的页面默认展开每个面板的评论框，包括空评论框。读者仍可收起；空评论框不计为已填写评论。`am render` 和 `am patch` 采用执行时的设置 |
| `colophon` | `on` | 在标题上方显示「Generated by Answer me with HTML · 时间 · ★ Star on GitHub」这一行。设为 `off` 后，之后生成或 patch 的页面不再带这一行；`generator` meta 标签保留 |
| `voice` | `auto` | 视频配音：`auto`（有 `ELEVENLABS_API_KEY` 用 ElevenLabs，否则用系统语音）、`elevenlabs`、`local`、`cmd`（`AM_TTS_CMD` 里的命令行 TTS，见[命令行配音](video.zh-CN.md)）、`system` 或 `off` |

配置保存在 `~/.answer-me-with-html/config.json`。稿件里写明的主题优先于默认值。`--open` 和 `--no-open` 只影响这一次。

`close_after_reply` 只对开启期间生成的页面生效。`am serve` 提供的页面会把作答存在服务端，所以开启后作答不会随标签页一起消失，剪贴板里仍有回复。页面里的链接（比如目录链接）跳转过之后，浏览器会拒绝关闭标签页，这时页面会提示你自己关闭。

## 少一点主动

默认情况下，只要页面更好懂，agent 就会出页面。嫌太多的话，有两种办法。两种都不要和高频模式同时用。

**只在你用话要求时出。** 把这条规则加到你的规则文件里，例如 `~/.claude/CLAUDE.md` 或 `AGENTS.md`：

> 除非我要求生成页面、图示或可视化讲解，或者说我没看懂，否则不要使用 answer-me-with-html skill。

这条规则在更新后还在。agent 仍然看得到这个 skill，所以靠自己的判断遵守规则。

**只用斜杠命令触发（Claude Code）。** 在已安装的 `SKILL.md` 的 frontmatter 里加一行 `disable-model-invocation: true`，例如 `~/.claude/skills/answer-me-with-html/SKILL.md`。之后 agent 完全看不到这个 skill，只有你输入 `/answer-me-with-html` 才会出页面。更新会替换这个文件，更新后要重新加这一行。见 [Claude Code skills 文档](https://code.claude.com/docs/en/skills)。

## 写作检查

Answer me with HTML 把其中容易用机器检查的部分做成了中英双语版，每次渲染时顺带检查：

- **句长:** 操作步骤不超过 20 个英文词或 35 个汉字，描述性句子不超过 25 词或 45 字。每段最多 6 句。
- **用词:** 英文换成常见词，比如 utilize 改成 use、prior to 改成 before。中文删掉虚动词，比如"进行优化"直接写"优化"。
- **句式:** 提示英文步骤里的被动语态（描述句可以用被动）、一句里用了三个以上的"的"、"赋能""闭环"这类套话，以及"下面我来""希望对你有帮助"这类开场白和结尾。
- **中文词表:** 错别字（登陆→登录）、含糊的量词（尽快、若干、大概、多次）、数字后的"以上 / 以下 / 以内"，以及一词多写（单击→点击、键入→输入、入参→参数）。只收几乎不会误报的词，取自[简明技术中文](https://github.com/mzopedia/simplified-technical-chinese)，一套参照 STE 方法整理的中文受控写作规范。
- **日文:** 含假名的稿件按日文处理：页面按钮用日文，页面带 `lang="ja"`。只检查句长和段长，字数上限同中文。要强制指定，在稿件里写 `lang: ja`。
- **其他语言:** 其他语言只检查长度：句子按词数计（中日文按字数计），段落按句数计。英文和中文的词表、被动语态规则都不会作用在它身上。

用 `/answer-me-with-html:config style strict` 调整严格程度，或者在单篇稿件里写 `style:`。
