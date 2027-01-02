# Local Agent Runtime

The desktop application starts this runtime as a local child process. The runtime binds
only to `127.0.0.1` and requires the per-launch bearer token supplied by the Tauri host.

## Configure a text provider

The first implementation supports direct API adapters for Anthropic and OpenAI. Configure
at least one key in the environment inherited by the desktop application, then launch it
from the same terminal:

```bash
python3 -m pip install -e apps/runtime
export ANTHROPIC_API_KEY="..."
# or
export OPENAI_API_KEY="..."

pnpm dev
```

If both providers are configured, choose one in the bottom AI composer. Optional model
overrides are `AI_CONTENT_STUDIO_ANTHROPIC_MODEL` and `AI_CONTENT_STUDIO_OPENAI_MODEL`.
When both providers are present, `AI_CONTENT_STUDIO_PROVIDER` may set the default to
`anthropic` or `openai`.

API keys are read by the local Python runtime and are never sent to the React frontend.
They are not persisted by this implementation. Restart the desktop application after
changing environment variables.

## Configure local speech transcription (optional)

The media library can use the local `whisper.cpp` CLI for offline speech transcription.
Install the CLI and download a GGML model separately; model files are not bundled or
downloaded automatically.

On macOS with Homebrew:

```bash
brew install whisper.cpp
git clone --depth 1 https://github.com/ggml-org/whisper.cpp.git "$HOME/whisper.cpp"
cd "$HOME/whisper.cpp"
sh ./models/download-ggml-model.sh small

export AI_CONTENT_STUDIO_WHISPER_MODEL="$HOME/whisper.cpp/models/ggml-small.bin"
# Optional: set a language code instead of automatic detection.
export AI_CONTENT_STUDIO_WHISPER_LANGUAGE=zh

cd /path/to/AI-Content-Studio
pnpm dev
```

The app discovers `whisper-cli` from `PATH` or common Homebrew locations. Set
`AI_CONTENT_STUDIO_WHISPER_CLI` if it is installed elsewhere. The model path is supplied
through `AI_CONTENT_STUDIO_WHISPER_MODEL`; `AI_CONTENT_STUDIO_WHISPER_LANGUAGE` defaults
to `auto`.

Transcription runs locally through FFmpeg and `whisper.cpp`. The first implementation
stores segment-level text and millisecond time ranges. It does not yet provide word-level
alignment, speaker diarization, translation, or automatic model downloads. Restart the
desktop application after changing environment variables.

## Multimodal shot understanding (experimental)

The desktop workspace can explicitly send up to six locally generated JPEG keyframes to the
configured OpenAI or Anthropic provider for a first-pass visual description. The runtime
validates image type, per-frame size, frame count, and the structured response contract.
Results include visible subjects/actions, visual details, candidate narrative roles,
confidence, and evidence. The result is persisted in the local media-library record as a
review hint only: it does not select footage or modify a script. Keyframes are transmitted
to the configured provider when the user triggers this action; this is not local-only
inference.


## AI 旁白生成（OpenAI Realtime）

为 Script 中尚未生成的 voiceover 提供显式生成入口。配置 `OPENAI_API_KEY` 后，工作区会逐条调用 OpenAI Realtime `gpt-realtime-2.1-mini`，生成 24 kHz 单声道 PCM WAV，写入本地项目素材库，并按实际探测时长回写对应 Script/Audio 时间范围。

Runtime 安装需包含 `openai[realtime]` 依赖（由 `pyproject.toml` 声明）。当前默认使用 `marin` 声线；生成音频必须由创作者试听确认。必须向最终观众清楚披露声音为 AI 合成，不得暗示为真人录音。模型可能改变原文措辞，生成后应使用本地 Whisper 转写与脚本核对。

## Current execution boundary

The runtime exposes authenticated provider discovery, text-generation, and experimental multimodal media-understanding endpoints.
Provider authentication is reported as unverified until a real request succeeds; the
presence of a key means only that the adapter is configured and can be attempted.

Agent responses are suggestions only. They are not automatically applied to the project,
and the Python runtime does not expose structured artifact patches, research browsing,
local media access, or FFmpeg execution from the text Agent. The dedicated multimodal endpoint accepts only user-supplied keyframe payloads. Local media operations run through explicit Tauri
commands with separate persistence and review boundaries.
