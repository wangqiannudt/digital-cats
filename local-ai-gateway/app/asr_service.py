from __future__ import annotations

import io
import math
from pathlib import Path
from dataclasses import dataclass


class ASRServiceError(RuntimeError):
    """ASR 服务错误。"""


@dataclass
class ASRResult:
    text: str
    confidence: float
    duration_ms: int
    model: str


class ASRService:
    def __init__(
        self,
        model_name: str = "small",
        compute_type: str = "int8",
        download_root: str = "/models/whisper",
    ) -> None:
        self.model_name = model_name
        self.compute_type = compute_type
        self.download_root = download_root
        self._model = None

    def initialize(self) -> None:
        if self._model is not None:
            return

        download_root = self.download_root
        try:
            Path(download_root).mkdir(parents=True, exist_ok=True)
        except OSError:
            download_root = '/tmp/digital-cats/whisper'
            Path(download_root).mkdir(parents=True, exist_ok=True)

        try:
            from faster_whisper import WhisperModel
        except Exception as exc:  # pragma: no cover - 环境依赖错误
            raise ASRServiceError(f"未安装 faster-whisper 依赖: {exc}") from exc

        self._model = WhisperModel(
            self.model_name,
            device="cpu",
            compute_type=self.compute_type,
            download_root=download_root,
        )

    def is_ready(self) -> bool:
        return self._model is not None

    def transcribe(self, audio_bytes: bytes, language: str = "zh") -> ASRResult:
        if self._model is None:
            raise ASRServiceError("本地 ASR 服务尚未初始化")

        if not audio_bytes:
            raise ASRServiceError("未收到音频内容")

        try:
            audio_io = io.BytesIO(audio_bytes)
            segments, info = self._model.transcribe(
                audio_io,
                language=language,
                vad_filter=True,
                beam_size=5,
            )

            text_parts: list[str] = []
            confidences: list[float] = []
            max_end_ms = 0

            for segment in segments:
                segment_text = segment.text.strip()
                if segment_text:
                    text_parts.append(segment_text)

                avg_logprob = getattr(segment, "avg_logprob", None)
                if isinstance(avg_logprob, (float, int)):
                    confidences.append(float(max(0.0, min(1.0, math.exp(avg_logprob)))))

                end_value = getattr(segment, "end", None)
                if isinstance(end_value, (float, int)):
                    max_end_ms = max(max_end_ms, int(float(end_value) * 1000))

            text = "".join(text_parts).strip()
            if not text:
                raise ASRServiceError("没有识别到语音内容，请再说一次")

            duration_sec = getattr(info, "duration", 0.0)
            duration_ms = max(max_end_ms, int(float(duration_sec) * 1000))
            confidence = sum(confidences) / len(confidences) if confidences else 0.0

            return ASRResult(
                text=text,
                confidence=round(confidence, 4),
                duration_ms=duration_ms,
                model=f"faster-whisper:{self.model_name}",
            )
        except ASRServiceError:
            raise
        except Exception as exc:
            raise ASRServiceError(f"语音识别失败：{exc}") from exc
