# 解释视频的细节

[English](video.md)

`am video` 的完整行为。首页只列了最常用的几条。

`am video` 做了这些事：

- **逐步构建**：第 N 句旁白播出时，图上出现第 N 步，箭头会一笔画出来。旁白比步数多时，多出的前几句当开场白。
- **口语旁白**：旁白是要念出来的，Agent 会写成当面讲解的口吻，而不是说明书腔。
- **镜头聚焦**：旁白里写 `[Server]`，镜头推向这个节点并高亮。整张图始终留在画面里，不会被裁掉。
- **跨场景变形**：下一个场景里同名的节点，会从旧位置平滑移到新位置，而不是硬切。
- **配音**：设置了 `ELEVENLABS_API_KEY` 就用 ElevenLabs（可选，[配置指南](elevenlabs.zh-CN.md)），否则用系统语音，都没有就只出字幕。如果 ElevenLabs 拒绝默认声音（免费套餐就会这样），整个视频改用系统语音，运行时会说明。在沙箱里，系统语音可能只写出静音：这时视频只有字幕，运行时会说明。如果用了 `--voice system`，或者修改的是有配音的视频，运行会停下，不改动任何文件。系统语音按每句旁白的语言在本机已装的语音里挑：macOS `say` 用这门语言已装的语音，繁体中文优先用台湾语音（`zh_TW`）；Linux 用 espeak-ng 对应的语音。某句的语言本机没有装语音时，这句只保留字幕不配音，运行时会说明是哪种语言——绝不会用别的语言的语音去念。每一拍的时长等于这句音频的长度，所以音画同步。
- **本地配音**：`--voice local` 调用你自己部署的 OpenAI 兼容 `POST /v1/audio/speech` 服务，要求返回 16 位 PCM WAV，比如用 [mlx-audio](https://github.com/Blaizzy/mlx-audio) 运行 Qwen3-TTS，或者用 [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)。`AM_TTS_URL` 填服务根地址；服务没有默认值时还要设 `AM_TTS_MODEL` 和 `AM_TTS_VOICE`，服务要求密钥时设 `AM_TTS_API_KEY`。`AM_TTS_EXTRA` 是模型专用参数（JSON 对象），并入每个请求；`AM_TTS_MODEL`、`AM_TTS_VOICE` 覆盖其中的同名字段，`input`、`response_format`、`stream` 总由 `am` 决定。某句音频比文字应有的时长短得多或长得多时，重新生成，每句最多 `AM_TTS_ATTEMPTS` 次（默认 3，设为 1 关闭检查）。`am patch` 沿用视频原来的配音方式。例：`AM_TTS_URL=http://127.0.0.1:8000 AM_TTS_MODEL=mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit AM_TTS_VOICE=vivian am video draft.md --voice local`。Kokoro 先运行 `docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest`，再运行 `AM_TTS_URL=http://127.0.0.1:8880 AM_TTS_MODEL=kokoro AM_TTS_VOICE=af_bella am video draft.md --voice local`。
- **命令行配音**：`--voice cmd` 为每句旁白运行一次命令行 TTS，不需要服务器，所以在不能监听端口的沙箱里也能用：[edge-tts](https://github.com/rany2/edge-tts)、[piper](https://github.com/OHF-Voice/piper1-gpl)、Kokoro 命令行，或沙箱外的 `say`。`AM_TTS_CMD` 是要运行的命令。`am` 自己把它拆成参数（空格分隔，`'…'` 和 `"…"` 把内容括成一个参数），不经过 shell 运行，所以旁白文字永远不会被当成 shell 语法。每个参数里，`{out}` 是命令写入音频的文件（必填），`{text_file}` 是存着这句旁白的文件，`{text}` 是这句旁白本身，`{lang}` 是这句的语言标签；这句旁白也会写进命令的标准输入。优先用 `{text_file}` 或标准输入，少用 `{text}`：以 `-` 开头的旁白可能被当成命令选项。不是 16 位 PCM WAV 的音频会用 ffmpeg 转换。片段和其他配音一样去掉首尾静音、走配音缓存；缓存键是命令和这句旁白（命令用了 `{lang}` 时还有语言），所以改了命令会重新合成每一句。找不到程序、退出码非零、没写出音频或只有静音时，渲染会停下并说明原因。edge-tts 用的是微软的在线语音，需要联网（`pip install edge-tts`；`edge-tts --list-voices` 列出全部语音）：`AM_TTS_CMD='edge-tts --voice zh-CN-XiaoxiaoNeural --file {text_file} --write-media {out}' am video draft.md --voice cmd`。piper 离线运行，从标准输入读文字：`AM_TTS_CMD='piper --model zh_CN-huayan-medium.onnx --output_file {out}'`。沙箱外的 macOS `say`：`AM_TTS_CMD='say -o {out} --file-format=WAVE --data-format=LEI16@22050 -f {text_file}'`。`am patch` 会沿用视频原来的配音，所以修改这种视频时要再设一次 `AM_TTS_CMD`。
- **音频映射**：`--audio-map lines.json` 从 JSON 对象读取已有音频，键是旁白，值是音频文件，例如 `{"客户端先发送 SYN。":"audio/01.mp3"}`。相对路径以映射文件所在目录为起点。匹配时会去掉一个开头的 `> ` 旁白标记和 `[ ]` 标记，并合并多余空白。旁白缺少对应的键或音频文件不存在时，渲染会停止并指出问题。音频与 `--voice local` 走同一套首尾静音裁剪、纯静音中止和语音缓存流程；缓存键包含映射文件以及每个音频文件的大小、修改时间和 SHA-256 内容哈希，音频变化后会重新读取。多声道 16 位 PCM WAV 会混成单声道；其他编码的 WAV 和非 WAV 音频用 ffmpeg 转换，没有 ffmpeg 时会给出清楚的错误。`--audio-map` 不能和显式的 `--voice` 一起使用；给出映射时会忽略配置的默认配音。用 `am patch` 修改这种视频时，要再次传入映射，或用 `--voice` 选择另一种配音。
- **和页面同一套外观**：默认是 blueprint 图纸风，带刻度外框和字母编号的图纸标题栏。稿件里写 `theme: 3b1b` 换成深色的 3Blue1Brown 风格；也支持 `theme: shadcn` 和 `mode: dark`。
- **章节与倍速**：控制条上方有一条章节栏，每个场景一个标签，当前章节高亮，点一下跳到那一幕并继续播放；进度条上的刻度也能点。倍速按钮在 0.5× 到 2× 之间循环，旁白和画面一起变快。
- **单个文件**：音频内嵌在页面里，离线也能播。播放器带一个导出按钮（⤓）：同一个视频由浏览器自己编码并下载，不用终端、不用 ffmpeg，按钮上显示进度，点遮罩可停止。它需要安全上下文（本地文件或 `localhost`）—— 走普通 HTTP 的页面拿不到 WebCodecs。加 `--mp4` 在页面旁边另存 1080p 的 MP4（H.264 + AAC），需要 ffmpeg，导出时间约为视频时长的 1.3 倍。加 `--webm` 另存同一个视频的 WebM（VP9 + Opus），由页面自己编码，不需要 ffmpeg，耗时取决于页面动的多少：本机实测 11 秒稿 28 秒、2:27 五幕片 13.5 分钟（笔记本电脑 CPU、1080p30）。两者都需要 Chrome 和 Node.js 22+，可以同时加。

示例视频（[examples/video-tcp.md](../examples/video-tcp.md)）时长约 80 秒，稿件只有 835 个字符，也就是几百个输出 token。不配音时渲染不到 1 秒，用系统语音配音约 3 秒。只有你要视频时 Agent 才会做视频；高频模式仍然只出页面。完整语法：`am help video`。
