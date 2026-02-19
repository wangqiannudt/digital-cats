from __future__ import annotations

import io
import os
import wave
from dataclasses import dataclass
from pathlib import Path


class TTSServiceError(RuntimeError):
    """TTS 服务错误。"""


@dataclass
class TTSResult:
    wav_bytes: bytes
    voice: str


class TTSService:
    def __init__(
        self,
        default_voice: str = "zh_CN-huayan-medium",
        download_dir: str = "/models/piper",
    ) -> None:
        self.default_voice = default_voice
        self.download_dir = Path(download_dir)
        try:
            self.download_dir.mkdir(parents=True, exist_ok=True)
        except OSError:
            self.download_dir = Path('/tmp/digital-cats/piper')
            self.download_dir.mkdir(parents=True, exist_ok=True)
        self._loaded_voices: dict[str, object] = {}

    def initialize(self) -> None:
        self.ensure_voice(self.default_voice)

    def is_ready(self) -> bool:
        return bool(self.list_available_voices())

    def list_available_voices(self) -> list[str]:
        voices: list[str] = []
        for model_path in sorted(self.download_dir.glob("*.onnx")):
            voice = model_path.name.replace(".onnx", "")
            config_path = self.download_dir / f"{voice}.onnx.json"
            if config_path.exists():
                voices.append(voice)
        return voices

    def ensure_voice(self, voice: str) -> str:
        target_voice = voice.strip()
        if not target_voice:
            target_voice = self.default_voice

        model_path, config_path = self._voice_paths(target_voice)
        if model_path.exists() and config_path.exists():
            return target_voice

        self._download_voice(target_voice)
        model_path, config_path = self._voice_paths(target_voice)
        if model_path.exists() and config_path.exists():
            return target_voice

        raise TTSServiceError(f"下载中文音色失败：{target_voice}")

    def resolve_voice(self, preferred_voice: str | None = None) -> str:
        preferred = (preferred_voice or "").strip()
        if preferred:
            try:
                return self.ensure_voice(preferred)
            except Exception:
                pass

        try:
            return self.ensure_voice(self.default_voice)
        except Exception:
            pass

        existing = self.list_available_voices()
        zh_cn = [voice for voice in existing if voice.startswith("zh_CN-")]
        if zh_cn:
            return zh_cn[0]

        if existing:
            return existing[0]

        raise TTSServiceError("没有可用的本地音色，请检查网络后重试")

    def synthesize(
        self,
        text: str,
        voice: str | None = None,
        length_scale: float = 1.0,
        noise_scale: float = 0.667,
        noise_w_scale: float = 0.8,
    ) -> TTSResult:
        if not text.strip():
            raise TTSServiceError("语音合成文本为空")

        voice_id = self.resolve_voice(voice)
        piper_voice = self._load_voice(voice_id)

        try:
            from piper.config import SynthesisConfig
        except Exception as exc:  # pragma: no cover - 环境依赖错误
            raise TTSServiceError(f"未安装 piper-tts 依赖: {exc}") from exc

        syn_config = SynthesisConfig(
            length_scale=length_scale,
            noise_scale=noise_scale,
            noise_w_scale=noise_w_scale,
        )

        with io.BytesIO() as wav_buffer:
            with wave.open(wav_buffer, "wb") as wav_file:
                piper_voice.synthesize_wav(
                    text,
                    wav_file,
                    syn_config=syn_config,
                    set_wav_format=True,
                )

            return TTSResult(wav_bytes=wav_buffer.getvalue(), voice=voice_id)

    def _load_voice(self, voice: str):
        cached = self._loaded_voices.get(voice)
        if cached is not None:
            return cached

        self.ensure_voice(voice)

        model_path, config_path = self._voice_paths(voice)

        try:
            from piper.voice import PiperVoice
        except Exception as exc:  # pragma: no cover - 环境依赖错误
            raise TTSServiceError(f"未安装 piper-tts 依赖: {exc}") from exc

        loaded_voice = PiperVoice.load(
            model_path=str(model_path),
            config_path=str(config_path),
            use_cuda=False,
            download_dir=str(self.download_dir),
        )
        self._loaded_voices[voice] = loaded_voice
        return loaded_voice

    def _download_voice(self, voice: str) -> None:
        try:
            from piper.download_voices import download_voice
        except Exception as exc:  # pragma: no cover - 环境依赖错误
            raise TTSServiceError(f"未安装 piper-tts 依赖: {exc}") from exc

        # 允许用户在容器里通过环境变量覆写 HuggingFace 加速镜像等。
        if os.environ.get("PIPER_HTTP_PROXY"):
            os.environ["HTTP_PROXY"] = os.environ["PIPER_HTTP_PROXY"]
            os.environ["HTTPS_PROXY"] = os.environ["PIPER_HTTP_PROXY"]

        try:
            download_voice(voice=voice, download_dir=self.download_dir, force_redownload=False)
        except Exception as exc:
            raise TTSServiceError(f"下载音色失败（{voice}）：{exc}") from exc

    def _voice_paths(self, voice: str) -> tuple[Path, Path]:
        model_path = self.download_dir / f"{voice}.onnx"
        config_path = self.download_dir / f"{voice}.onnx.json"
        return model_path, config_path
