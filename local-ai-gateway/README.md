# Local AI Gateway

Digital Cats 的本地 AI 网关（FastAPI），统一暴露：

- `GET /health`
- `POST /v1/asr`
- `POST /v1/chat`
- `POST /v1/chat/stream`
- `POST /v1/tts`
- `GET /v1/voices`

## 技术方案

- ASR: `faster-whisper`（默认 `small` + `int8`）
- TTS: `piper-tts`（默认 `zh_CN-huayan-medium`）
- LLM: Ollama（默认 `qwen2.5:1.5b`）

## 本地运行（Docker）

从项目根目录启动：

```bash
cd /Users/ali/dev/digital-cats
docker compose -f docker-compose.local-ai.yml up -d --build
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:1.5b
# 可选：更高质量
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:3b
curl http://127.0.0.1:8787/health
```

## 环境变量

- `LOCAL_ASR_MODEL`：默认 `small`
- `LOCAL_ASR_COMPUTE_TYPE`：默认 `int8`
- `LOCAL_ASR_DOWNLOAD_DIR`：默认 `/models/whisper`
- `LOCAL_TTS_VOICE`：默认 `zh_CN-huayan-medium`
- `LOCAL_TTS_DOWNLOAD_DIR`：默认 `/models/piper`
- `LOCAL_LLM_MODEL`：默认 `qwen2.5:1.5b`
- `LOCAL_LLM_KEEP_ALIVE`：默认 `30m`
- `OLLAMA_BASE_URL`：默认 `http://ollama:11434`
- `LOCAL_GATEWAY_CORS`：逗号分隔 origins

## 首次启动耗时

首次启动会下载模型文件，耗时和网速相关：

- Whisper small：数百 MB
- Piper 中文音色：几十 MB 到百 MB 级
- Qwen2.5:1.5b：约 1 GB+
- Qwen2.5:3b：约 2 GB+（可选）

## 低延迟增强

- `/v1/chat` 支持 `keep_alive`、`num_ctx` 参数，并返回 `timing.llm_ms`。
- `/v1/chat/stream` 提供 SSE 流式输出，适合前端逐段渲染。
- 网关启动后会对默认 LLM 做一次 warmup，降低首轮冷启动延迟。

## 冒烟脚本

项目根目录有脚本：

```bash
/Users/ali/dev/digital-cats/scripts/smoke-local-ai.sh
```
