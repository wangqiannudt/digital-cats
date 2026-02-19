from __future__ import annotations

import json
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse

from .asr_service import ASRService, ASRServiceError
from .llm_service import LLMServiceError, OllamaLLMService
from .schemas import (
    ASRResponse,
    ChatRequest,
    ChatResponse,
    HealthItem,
    HealthResponse,
    TTSRequest,
    TimingMetrics,
    VoiceListResponse,
)
from .tts_service import TTSService, TTSServiceError

logger = logging.getLogger(__name__)
logging.basicConfig(level=os.getenv("LOCAL_GATEWAY_LOG_LEVEL", "INFO").upper())


class AppConfig:
    def __init__(self) -> None:
        self.asr_model = os.getenv("LOCAL_ASR_MODEL", "small")
        self.asr_compute_type = os.getenv("LOCAL_ASR_COMPUTE_TYPE", "int8")
        self.asr_download_dir = os.getenv("LOCAL_ASR_DOWNLOAD_DIR", "/models/whisper")

        self.tts_default_voice = os.getenv("LOCAL_TTS_VOICE", "zh_CN-huayan-medium")
        self.tts_download_dir = os.getenv("LOCAL_TTS_DOWNLOAD_DIR", "/models/piper")

        self.llm_model = os.getenv("LOCAL_LLM_MODEL", "qwen2.5:1.5b")
        self.llm_base_url = os.getenv("OLLAMA_BASE_URL", "http://ollama:11434")
        self.llm_keep_alive = os.getenv("LOCAL_LLM_KEEP_ALIVE", "30m")

        self.cors_origins = [
            origin.strip()
            for origin in os.getenv(
                "LOCAL_GATEWAY_CORS",
                "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174",
            ).split(",")
            if origin.strip()
        ]


def create_app(
    asr_service: ASRService | None = None,
    tts_service: TTSService | None = None,
    llm_service: OllamaLLMService | None = None,
    config: AppConfig | None = None,
) -> FastAPI:
    app_config = config or AppConfig()

    asr = asr_service or ASRService(
        model_name=app_config.asr_model,
        compute_type=app_config.asr_compute_type,
        download_root=app_config.asr_download_dir,
    )
    tts = tts_service or TTSService(
        default_voice=app_config.tts_default_voice,
        download_dir=app_config.tts_download_dir,
    )
    llm = llm_service or OllamaLLMService(
        base_url=app_config.llm_base_url,
        default_model=app_config.llm_model,
    )

    readiness = {
        "asr": HealthItem(ready=False, detail="未初始化"),
        "tts": HealthItem(ready=False, detail="未初始化"),
        "llm": HealthItem(ready=False, detail="未初始化"),
    }

    def refresh_asr_readiness() -> None:
        try:
            asr.initialize()
            readiness["asr"] = HealthItem(ready=True, detail=f"模型 {app_config.asr_model}")
        except Exception as exc:
            readiness["asr"] = HealthItem(ready=False, detail=f"ASR 初始化失败：{exc}")

    def refresh_tts_readiness() -> None:
        try:
            tts.initialize()
            readiness["tts"] = HealthItem(ready=True, detail=f"音色 {tts.resolve_voice(app_config.tts_default_voice)}")
        except Exception as exc:
            readiness["tts"] = HealthItem(ready=False, detail=f"TTS 初始化失败：{exc}")

    async def refresh_llm_readiness(model_name: str | None = None) -> None:
        use_model = model_name or app_config.llm_model
        try:
            available = await llm.verify_model_available(use_model)
        except Exception as exc:  # pragma: no cover - 网络异常保护
            readiness["llm"] = HealthItem(ready=False, detail=f"本地模型状态检查失败：{exc}")
            return

        if available:
            readiness["llm"] = HealthItem(ready=True, detail=f"模型 {use_model}")
        else:
            readiness["llm"] = HealthItem(
                ready=False,
                detail=f"未检测到本地模型 {use_model}，请执行: ollama pull {use_model}",
            )

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        try:
            asr.initialize()
            readiness["asr"] = HealthItem(ready=True, detail=f"模型 {app_config.asr_model}")
        except Exception as exc:
            logger.exception("ASR 初始化失败")
            readiness["asr"] = HealthItem(ready=False, detail=f"ASR 初始化失败：{exc}")

        try:
            tts.initialize()
            readiness["tts"] = HealthItem(ready=True, detail=f"音色 {tts.resolve_voice(app_config.tts_default_voice)}")
        except Exception as exc:
            logger.exception("TTS 初始化失败")
            readiness["tts"] = HealthItem(ready=False, detail=f"TTS 初始化失败：{exc}")

        try:
            await llm.initialize()
            if llm.is_ready():
                readiness["llm"] = HealthItem(ready=True, detail=f"模型 {app_config.llm_model}")
                try:
                    await llm.warmup(model=app_config.llm_model, keep_alive=app_config.llm_keep_alive)
                except Exception as warmup_error:  # pragma: no cover - 仅日志告警
                    logger.warning("LLM 预热失败: %s", warmup_error)
            else:
                readiness["llm"] = HealthItem(
                    ready=False,
                    detail=f"未检测到本地模型 {app_config.llm_model}，请执行: ollama pull {app_config.llm_model}",
                )
        except Exception as exc:
            logger.exception("LLM 初始化失败")
            readiness["llm"] = HealthItem(ready=False, detail=f"LLM 初始化失败：{exc}")

        yield

    app = FastAPI(title="Digital Cats Local AI Gateway", version="1.0.0", lifespan=lifespan)
    app.state.asr = asr
    app.state.tts = tts
    app.state.llm = llm
    app.state.readiness = readiness
    app.state.config = app_config

    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_config.cors_origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        if not readiness["asr"].ready:
            refresh_asr_readiness()

        if not readiness["tts"].ready:
            refresh_tts_readiness()

        if not readiness["llm"].ready:
            await refresh_llm_readiness()

        all_ready = all(item.ready for item in readiness.values())
        return HealthResponse(
            status="ok" if all_ready else "degraded",
            asr=readiness["asr"],
            tts=readiness["tts"],
            llm=readiness["llm"],
        )

    @app.post("/v1/asr", response_model=ASRResponse)
    async def recognize(
        audio: UploadFile = File(...),
        language: str = Form("zh"),
        model: str | None = Form(None),
    ) -> ASRResponse:
        _ = model
        if not readiness["asr"].ready:
            refresh_asr_readiness()
            if not readiness["asr"].ready:
                raise HTTPException(status_code=503, detail=readiness["asr"].detail or "本地 ASR 服务未就绪")

        content = await audio.read()
        if not content:
            raise HTTPException(status_code=400, detail="未收到音频文件")

        try:
            result = asr.transcribe(content, language=language)
            return ASRResponse(
                text=result.text,
                confidence=result.confidence,
                duration_ms=result.duration_ms,
                model=result.model,
            )
        except ASRServiceError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("ASR 处理失败")
            raise HTTPException(status_code=500, detail=f"语音识别失败：{exc}") from exc

    @app.post("/v1/chat", response_model=ChatResponse)
    async def chat(payload: ChatRequest) -> ChatResponse:
        if not readiness["llm"].ready:
            await refresh_llm_readiness(payload.model)
            if not readiness["llm"].ready:
                raise HTTPException(status_code=503, detail=readiness["llm"].detail or "本地模型未就绪")

        try:
            result = await llm.chat(
                messages=[message.model_dump() for message in payload.messages],
                model=payload.model,
                temperature=payload.temperature,
                max_tokens=payload.max_tokens,
                keep_alive=payload.keep_alive,
                num_ctx=payload.num_ctx,
            )
            return ChatResponse(
                content=result.content,
                model=result.model,
                usage=result.usage,
                timing=TimingMetrics(llm_ms=result.timing_ms),
            )
        except LLMServiceError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("LLM 处理失败")
            raise HTTPException(status_code=500, detail=f"对话生成失败：{exc}") from exc

    @app.post("/v1/chat/stream")
    async def chat_stream(payload: ChatRequest) -> StreamingResponse:
        if not readiness["llm"].ready:
            await refresh_llm_readiness(payload.model)
            if not readiness["llm"].ready:
                raise HTTPException(status_code=503, detail=readiness["llm"].detail or "本地模型未就绪")

        async def event_generator():
            try:
                async for chunk in llm.stream_chat(
                    messages=[message.model_dump() for message in payload.messages],
                    model=payload.model,
                    temperature=payload.temperature,
                    max_tokens=payload.max_tokens,
                    keep_alive=payload.keep_alive,
                    num_ctx=payload.num_ctx,
                ):
                    yield f"data: {json.dumps(chunk, ensure_ascii=False)}\\n\\n"
                yield "data: [DONE]\\n\\n"
            except LLMServiceError as exc:
                error_payload = {"error": str(exc), "done": True}
                yield f"data: {json.dumps(error_payload, ensure_ascii=False)}\\n\\n"

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post("/v1/tts")
    async def tts_synthesize(payload: TTSRequest) -> Response:
        if not readiness["tts"].ready:
            refresh_tts_readiness()
            if not readiness["tts"].ready:
                raise HTTPException(status_code=503, detail=readiness["tts"].detail or "本地 TTS 服务未就绪")

        try:
            result = tts.synthesize(
                text=payload.text,
                voice=payload.voice,
                length_scale=payload.length_scale,
                noise_scale=payload.noise_scale,
                noise_w_scale=payload.noise_w_scale,
            )
            return Response(
                content=result.wav_bytes,
                media_type="audio/wav",
                headers={"X-TTS-Voice": result.voice},
            )
        except TTSServiceError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("TTS 处理失败")
            raise HTTPException(status_code=500, detail=f"语音合成失败：{exc}") from exc

    @app.get("/v1/voices", response_model=VoiceListResponse)
    async def voices() -> VoiceListResponse:
        try:
            return VoiceListResponse(voices=tts.list_available_voices())
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"读取音色列表失败：{exc}") from exc

    return app


app = create_app()
