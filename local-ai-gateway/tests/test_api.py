from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import AppConfig, create_app


class FakeASRService:
    def initialize(self) -> None:
        return

    def transcribe(self, audio_bytes: bytes, language: str = "zh"):
        return type(
            "ASRResult",
            (),
            {
                "text": "你好呀",
                "confidence": 0.9,
                "duration_ms": 1200,
                "model": "faster-whisper:small",
            },
        )()


class FakeTTSService:
    def initialize(self) -> None:
        return

    def resolve_voice(self, voice: str | None = None) -> str:
        return "zh_CN-huayan-medium"

    def list_available_voices(self) -> list[str]:
        return ["zh_CN-huayan-medium"]

    def synthesize(self, text: str, voice: str | None = None, **_: float):
        return type("TTSResult", (), {"wav_bytes": b"RIFF....WAVE", "voice": self.resolve_voice(voice)})()


class FakeLLMService:
    def __init__(self) -> None:
        self._ready = False
        self.last_kwargs: dict[str, object] = {}

    async def initialize(self) -> None:
        self._ready = True

    def is_ready(self) -> bool:
        return self._ready

    async def verify_model_available(self, model_name: str) -> bool:
        _ = model_name
        return True

    async def warmup(self, model: str | None = None, keep_alive: str = "30m") -> None:
        _ = model
        _ = keep_alive

    async def chat(self, messages: list[dict[str, str]], model: str | None = None, **kwargs: float):
        _ = messages
        self.last_kwargs = kwargs
        return type(
            "LLMResult",
            (),
            {
                "content": "[emotion:happy] 你好喵~",
                "model": model or "qwen2.5:3b",
                "usage": {"prompt_tokens": 1, "completion_tokens": 2, "total_tokens": 3},
                "timing_ms": 12,
            },
        )()

    async def stream_chat(self, messages: list[dict[str, str]], model: str | None = None, **kwargs: float):
        _ = messages
        self.last_kwargs = kwargs
        yield {"delta": "你好", "done": False, "model": model or "qwen2.5:3b"}
        yield {
            "delta": "喵~",
            "done": True,
            "model": model or "qwen2.5:3b",
            "usage": {"prompt_tokens": 1, "completion_tokens": 2, "total_tokens": 3},
            "timing": {"llm_ms": 12},
        }


def build_test_app():
    config = AppConfig()
    fake_llm = FakeLLMService()
    app = create_app(
        asr_service=FakeASRService(),
        tts_service=FakeTTSService(),
        llm_service=fake_llm,
        config=config,
    )
    app.state.test_fake_llm = fake_llm
    return app


def test_health():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "asr" in data
        assert "tts" in data
        assert "llm" in data


def test_asr_endpoint():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.post(
            "/v1/asr",
            files={"audio": ("test.webm", b"fake-audio", "audio/webm")},
            data={"language": "zh"},
        )
        assert response.status_code == 200
        data = response.json()
        assert data["text"] == "你好呀"
        assert data["model"].startswith("faster-whisper")


def test_chat_endpoint():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.post(
            "/v1/chat",
            json={
                "messages": [
                    {"role": "system", "content": "你是一只猫"},
                    {"role": "user", "content": "你好"},
                ],
                "model": "qwen2.5:3b",
                "keep_alive": "30m",
                "num_ctx": 2048,
            },
        )
        assert response.status_code == 200
        data = response.json()
        assert "content" in data
        assert data["model"] == "qwen2.5:3b"
        assert data["timing"]["llm_ms"] >= 0
        fake_llm = client.app.state.test_fake_llm
        assert fake_llm.last_kwargs["keep_alive"] == "30m"
        assert fake_llm.last_kwargs["num_ctx"] == 2048


def test_chat_stream_endpoint():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.post(
            "/v1/chat/stream",
            json={
                "messages": [
                    {"role": "system", "content": "你是一只猫"},
                    {"role": "user", "content": "你好"},
                ],
                "model": "qwen2.5:1.5b",
                "keep_alive": "15m",
                "num_ctx": 1024,
            },
        )
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        assert "data:" in response.text
        assert "你好" in response.text


def test_tts_endpoint():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.post(
            "/v1/tts",
            json={"text": "你好", "voice": "zh_CN-huayan-medium"},
        )
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("audio/wav")


def test_voices_endpoint():
    app = build_test_app()
    with TestClient(app) as client:
        response = client.get("/v1/voices")
        assert response.status_code == 200
        data = response.json()
        assert "zh_CN-huayan-medium" in data["voices"]
