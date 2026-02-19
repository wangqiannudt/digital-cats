# Digital Cats Web

一个可交互的 3D 数字猫咪应用（Vue 3 + TypeScript + Three.js），支持语音输入、本地模型对话和语音回复。

## 功能概览

- 按住说话：录音手势由 `RecordButton` 负责
- 统一对话引擎：`useConversation` 统一编排 ASR -> LLM -> TTS
- Provider 可切换：ASR/TTS 支持 `local` / `browser` / `glm`，LLM 支持 `local` / `glm`
- 默认低延迟优先：浏览器 ASR + 本地 TTS + 本地 LLM(`qwen2.5:1.5b`)
- 3D 角色联动：状态、情绪、嘴型由单向状态驱动
- 模型缺失回退：未检测到 GLB 时自动使用程序化猫咪并提示
- 思考阶段细化：`识别中 -> 理解中 -> 组织回复中 -> 合成中`
- 本地流式对话：支持 `/v1/chat/stream`，流式失败自动回退普通 `/v1/chat`

## 运行要求

- Node.js 建议 `>= 22.12.0`（Vite 7 要求）
- npm
- 推荐先启动本地网关：`/Users/ali/dev/digital-cats/docker-compose.local-ai.yml`

## 快速开始

```bash
npm install
npm run dev
```

默认开发端口：`5173`。

## 本地 AI 服务（推荐）

在项目根目录启动：

```bash
cd /Users/ali/dev/digital-cats
docker compose -f docker-compose.local-ai.yml up -d --build
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:1.5b
# 可选：更高质量但更慢
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:3b
curl http://127.0.0.1:8787/health
```

## 设置项说明（全中文）

首次进入后在右上角设置面板配置：

- 语音识别服务：`local` / `browser` / `glm`
- 语音合成服务：`local` / `browser` / `glm`
- 模型理解服务：`local` / `glm`
- 延迟策略：`fast` / `balanced` / `quality`
- 优先浏览器识别：开启后 browser ASR 失败自动回退 local ASR
- 本地网关地址（默认 `http://127.0.0.1:8787`）
- 本地 LLM 模型（默认 `qwen2.5:1.5b`）
- 模型保活时长（默认 `30m`）
- 上下文窗口（默认 `2048`）
- 本地 ASR 模型（默认 `small`）
- 本地 TTS 音色（默认 `zh_CN-huayan-medium`）
- 云端回退（默认关闭）
- 智谱接口密钥（仅在使用 `glm` 或开启云端回退时需要）

说明：

- `browser` provider 依赖浏览器 `SpeechRecognition` / `SpeechSynthesis` 能力。
- `local` provider 依赖本地网关和 Ollama。
- `ASR` 回退链：`browser -> local`（默认开启）。
- `TTS` 回退链：`local -> browser`。
- `LLM` 失败时会先同模型重试，再在 `qwen2.5:1.5b <-> qwen2.5:3b` 间自动切换。

## 脚本

```bash
npm run dev        # 本地开发
npm run typecheck  # TypeScript 检查
npm run test       # Vitest 单元测试
npm run build      # 类型检查 + 生产构建
npm run preview    # 预览构建产物
```

## 测试覆盖（最小闭环）

- `src/composables/useConversation.spec.ts`
- `src/stores/settings.spec.ts`
- `src/three/animation/LipSyncDriver.spec.ts`
- `src/components/controls/RecordButton.spec.ts`
