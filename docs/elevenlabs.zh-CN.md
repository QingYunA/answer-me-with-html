# 用 ElevenLabs 配音

[English](elevenlabs.md)

`am video` 可以用 [ElevenLabs](https://elevenlabs.io) 朗读旁白。没有 key 时用系统语音，所以这一步是可选的。

## 配置

1. 在 ElevenLabs 后台创建 API key。只勾选 **Text to Speech**（语音合成）权限就够了，`am` 不调用别的接口。
2. 设置环境变量，再渲染。

   ```bash
   export ELEVENLABS_API_KEY="sk_..."     # 想长期生效，就把这行写进 ~/.zshrc
   am video draft.md                      # 有 key 就自动用 ElevenLabs
   am video draft.md --voice elevenlabs   # 没有 key 时直接报错
   ```

Agent 只能读到启动它之前已经设好的变量。想把 ElevenLabs 固定为默认配音，运行 `am config set voice elevenlabs`。

## 选声音和模型（可选）

声音和模型适合的语言、风格因人而异，请按自己的需求选：

| 变量 | 作用 | 不设时 |
| :--- | :--- | :--- |
| `ELEVENLABS_VOICE_ID` | 声音。在 ElevenLabs 的声音页复制 ID | `7QN34D2r3hCNwbOYIeK0`（Warren） |
| `ELEVENLABS_MODEL_ID` | 模型，如 `eleven_v4_turbo`、`eleven_flash_v2_5`、`eleven_multilingual_v2` | `eleven_v4_turbo` |

以前的默认声音 Will [将在 2026 年 12 月 31 日停用](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices)，Warren 是 ElevenLabs 建议的替代声音。想要听起来是母语的中文，请自己选中文声音。各模型支持的语言见[模型列表](https://elevenlabs.io/docs/overview/models)。

ElevenLabs 声音库里的声音（包括 Warren）[在免费套餐下不能通过 API 使用](https://elevenlabs.io/docs/overview/capabilities/voices)，调用时会返回 `402 paid_plan_required`。ElevenLabs 拒绝默认声音时，`am` 会改用系统语音为整个视频配音，并打印一行提示。没有系统语音时，视频只有字幕。免费套餐想用 ElevenLabs，请把 `ELEVENLABS_VOICE_ID` 设成你的套餐能用的声音。你在这里设置的声音，`am` 不会替换；用 `--voice elevenlabs` 或 `am config set voice elevenlabs` 指定 ElevenLabs 时，也不会切换。

视频只记住是谁配的音，不记住你用过的参数。用 `am patch` 修改视频时，想继续用 ElevenLabs，或在切换后换回来，请加 `--voice elevenlabs`。没有系统语音可以接替时，修改会停下，视频保留原来的配音。

## 费用与缓存

ElevenLabs 按字符计费。每句旁白只合成一次，按声音、模型和文本缓存在 `~/.answer-me-with-html/cache/tts/`。只有改过的句子，或换了声音、模型，才会重新计费。

## 报错

命令行的提示是英文的：

| 报错 | 原因 |
| :--- | :--- |
| `ElevenLabs returned 401` 或 `missing_permissions` | key 不对，或没有语音合成权限 |
| `ElevenLabs returned 402`，含 `paid_plan_required` | 你是免费套餐，而这个声音来自声音库。只有自己设置了声音，或用 `--voice elevenlabs`、配置项指定了 ElevenLabs 时，才会看到这个报错；其他情况下 `am` 会自动改用系统语音。请换成你的套餐能用的声音、加 `--voice system`，或升级套餐 |
| `ElevenLabs returned 402`，含 `insufficient_credits` | ElevenLabs 额度用完了；加 `--voice system`，或充值 |
| `Cannot connect to ElevenLabs` | 60 秒内没有响应，或没有网络；加 `--voice off` 只出字幕 |
