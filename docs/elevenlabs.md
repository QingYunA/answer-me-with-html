# Narration with ElevenLabs

[简体中文](elevenlabs.zh-CN.md)

`am video` can read the narration with [ElevenLabs](https://elevenlabs.io). Without a key it uses the system voice, so this setup is optional.

## Set up

1. In the ElevenLabs dashboard, create an API key. A key limited to **Text to Speech** is enough; `am` calls nothing else.
2. Export the key, then render.

   ```bash
   export ELEVENLABS_API_KEY="sk_..."     # add this line to ~/.zshrc to keep it
   am video draft.md                      # uses ElevenLabs when the key is set
   am video draft.md --voice elevenlabs   # stops with an error if the key is missing
   ```

An agent only sees the key if it was set before you started the agent. To always use ElevenLabs instead of letting `am` pick, run `am config set voice elevenlabs`.

## Choose a voice and a model (optional)

Voices and models suit different languages and tastes, so pick your own:

| Variable | What it sets | If you do not set it |
| :--- | :--- | :--- |
| `ELEVENLABS_VOICE_ID` | The voice. Copy the ID from your ElevenLabs voices page | `7QN34D2r3hCNwbOYIeK0` (Warren) |
| `ELEVENLABS_MODEL_ID` | The model, such as `eleven_v4_turbo`, `eleven_flash_v2_5` or `eleven_multilingual_v2` | `eleven_v4_turbo` |

Warren is the voice ElevenLabs suggests in place of Will, the earlier default, which [expires on December 31, 2026](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices). For Chinese that sounds native, choose a Chinese voice yourself. See the [model list](https://elevenlabs.io/docs/overview/models) for what each model supports.

Voices from the ElevenLabs Voice Library, Warren included, [are not available through the API on the free plan](https://elevenlabs.io/docs/overview/capabilities/voices): it answers `402 paid_plan_required`. When ElevenLabs refuses the default voice, `am` makes the whole video with the system voice and prints one line that says so. Without a system voice, the video has captions only. To use ElevenLabs on the free plan, set `ELEVENLABS_VOICE_ID` to a voice your plan allows. `am` never replaces a voice you set there, and it does not switch when you choose ElevenLabs with `--voice elevenlabs` or `am config set voice elevenlabs`.

A video remembers which voice read it, not the flag you used. When you patch it, add `--voice elevenlabs` to stay with ElevenLabs, or to go back to it after a switch. If no system voice can take over, the patch stops and the video keeps its sound.

## Cost and cache

ElevenLabs bills per character. Each narration line is generated once and cached in `~/.answer-me-with-html/cache/tts/` by voice, model and text. You pay again only for the lines you change, or when you change the voice or the model.

## Errors

These are the messages you may meet:

| Message | Cause |
| :--- | :--- |
| `ElevenLabs returned 401` or `missing_permissions` | The key is wrong, or it lacks the Text to Speech permission |
| `ElevenLabs returned 402` with `paid_plan_required` | Your plan is free and the voice is a library voice. You see this error for a voice you set yourself, or when you chose ElevenLabs with `--voice elevenlabs` or in the config; otherwise `am` switches to the system voice by itself. Choose a voice your plan allows, add `--voice system`, or upgrade |
| `ElevenLabs returned 402` with `insufficient_credits` | Your ElevenLabs credits are used up; add `--voice system`, or add credits |
| `Cannot connect to ElevenLabs` | No response in 60 seconds, or no network; add `--voice off` for captions only |
