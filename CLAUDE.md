# CLAUDE.md

## Project Overview

**Digital Cats (数字猫咪)** - 一个可交互的 3D 数字猫咪应用，支持本地语音与本地模型对话。

- 前端目录：`/Users/ali/dev/digital-cats/digital-cats-web`
- 本地网关目录：`/Users/ali/dev/digital-cats/local-ai-gateway`
- 技术栈：Vue 3 + TypeScript + Vite + Pinia + Three.js + FastAPI + Ollama
- 默认策略：低延迟优先（ASR 默认 browser，TTS/LLM 默认 local，不自动消耗云端额度）

## Common Commands

### 前端

```bash
cd /Users/ali/dev/digital-cats/digital-cats-web
npm run dev
npm run typecheck
npm run test
npm run build
npm run preview
```

### 本地 AI 网关

```bash
cd /Users/ali/dev/digital-cats
docker compose -f docker-compose.local-ai.yml up -d --build
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:1.5b
# 可选高质量模型
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:3b
curl http://127.0.0.1:8787/health
```

## Current Architecture

### Conversation Engine

`/Users/ali/dev/digital-cats/digital-cats-web/src/composables/useConversation.ts`

统一编排语音和对话流程，外部通过以下命令调用：

- `startCapture()`
- `stopCaptureAndProcess()`
- `cancel()`
- `reconfigure()`

流程：

1. Capture（browser ASR 或 recorder+local/glm ASR）
2. LLM（local 或 glm）
3. Speak（browser 或 local/glm TTS + AudioPlayer）
4. 音量回调驱动嘴型（`onAudioLevel`）

### Local AI Gateway

`/Users/ali/dev/digital-cats/local-ai-gateway/app/main.py`

统一接口：

- `GET /health`
- `POST /v1/asr`
- `POST /v1/chat`
- `POST /v1/chat/stream`
- `POST /v1/tts`
- `GET /v1/voices`

服务组件：

- ASR: `faster-whisper`
- TTS: `piper-tts`
- LLM: `ollama`（默认 `qwen2.5:1.5b`，可切换 `qwen2.5:3b`）

### UI / State

- `src/stores/settings.ts`
  - 包含 `asrProvider` / `ttsProvider` / `llmProvider`
  - 包含 `latencyMode` / `preferBrowserAsr` / `localLlmKeepAlive` / `localLlmNumCtx`
  - 包含本地网关与模型配置
  - localStorage 持久化 + 旧配置兼容迁移
- `src/stores/conversation.ts`
  - 状态：`idle | listening | thinking | speaking | error`
  - thinking 阶段：`识别中 | 理解中 | 组织回复中 | 合成中`

### 3D Scene

- `src/components/scene/SceneContainer.vue`
- `src/three/scene/SceneManager.ts`
- `src/three/models/CatModel.ts`
- `src/three/animation/AnimationController.ts`
- `src/three/animation/LipSyncDriver.ts`

如果 `public/models/cat/cat.glb` 缺失，会自动 fallback 程序化猫咪。

## Notes

- 浏览器 ASR 依赖 `SpeechRecognition`（Chrome/Edge 可用性更好）
- 浏览器 TTS 依赖 `speechSynthesis`
- Vite 7 对 Node 版本要求较高（建议 `>=22.12`）
- 本地服务首次启动需要下载模型，耗时取决于网络
