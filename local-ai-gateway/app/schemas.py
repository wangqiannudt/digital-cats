from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class HealthItem(BaseModel):
    ready: bool
    detail: str | None = None


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    asr: HealthItem
    tts: HealthItem
    llm: HealthItem


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1)
    model: str | None = None
    temperature: float = 0.7
    max_tokens: int = 256
    keep_alive: str = "30m"
    num_ctx: int = 2048


class TimingMetrics(BaseModel):
    asr_ms: int | None = None
    llm_ms: int | None = None
    tts_ms: int | None = None


class ChatResponse(BaseModel):
    content: str
    model: str
    usage: dict[str, int] | None = None
    timing: TimingMetrics | None = None


class ASRResponse(BaseModel):
    text: str
    confidence: float
    duration_ms: int
    model: str


class TTSRequest(BaseModel):
    text: str = Field(min_length=1)
    voice: str | None = None
    length_scale: float = 1.0
    noise_scale: float = 0.667
    noise_w_scale: float = 0.8


class VoiceListResponse(BaseModel):
    voices: list[str]
