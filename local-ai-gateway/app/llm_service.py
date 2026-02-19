from __future__ import annotations

import json
from dataclasses import dataclass
from time import perf_counter
from typing import AsyncIterator

import httpx


class LLMServiceError(RuntimeError):
    """LLM 服务错误。"""


@dataclass
class LLMResult:
    content: str
    model: str
    usage: dict[str, int] | None
    timing_ms: int


class OllamaLLMService:
    def __init__(
        self,
        base_url: str = "http://ollama:11434",
        default_model: str = "qwen2.5:3b",
        timeout_sec: int = 120,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.default_model = default_model
        self.timeout_sec = timeout_sec
        self._ready = False
        self._ready_detail = "未检查"

    async def initialize(self) -> None:
        self._ready = await self.verify_model_available(self.default_model)
        self._ready_detail = "就绪" if self._ready else f"未检测到模型 {self.default_model}"

    def is_ready(self) -> bool:
        return self._ready

    def get_ready_detail(self) -> str:
        return self._ready_detail

    async def verify_model_available(self, model_name: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=self.timeout_sec) as client:
                response = await client.get(f"{self.base_url}/api/tags")

            if response.status_code != 200:
                return False

            payload = response.json()
            models = payload.get("models", [])
            names = {
                item.get("name", "")
                for item in models
                if isinstance(item, dict)
            }
            return model_name in names
        except Exception:
            return False

    async def warmup(self, model: str | None = None, keep_alive: str = "30m") -> None:
        await self.chat(
            messages=[{"role": "user", "content": "你好"}],
            model=model,
            temperature=0.0,
            max_tokens=1,
            keep_alive=keep_alive,
            num_ctx=1024,
        )

    async def chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 256,
        keep_alive: str = "30m",
        num_ctx: int = 2048,
    ) -> LLMResult:
        use_model = model or self.default_model

        payload = {
            "model": use_model,
            "messages": messages,
            "stream": False,
            "keep_alive": keep_alive,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
                "num_ctx": num_ctx,
            },
        }

        start = perf_counter()

        try:
            async with httpx.AsyncClient(timeout=self.timeout_sec) as client:
                response = await client.post(f"{self.base_url}/api/chat", json=payload)
        except Exception as exc:
            raise LLMServiceError(f"无法连接本地模型服务（Ollama）：{exc}") from exc

        if response.status_code != 200:
            detail = ""
            try:
                err_json = response.json()
                detail = err_json.get("error", "")
            except Exception:
                detail = response.text
            raise LLMServiceError(f"本地模型调用失败：HTTP {response.status_code} {detail}".strip())

        data = response.json()
        message = data.get("message") if isinstance(data, dict) else None
        content = ""
        if isinstance(message, dict):
            content = str(message.get("content", "")).strip()

        if not content:
            raise LLMServiceError("本地模型返回空内容")

        prompt_tokens = int(data.get("prompt_eval_count", 0) or 0)
        completion_tokens = int(data.get("eval_count", 0) or 0)
        usage = {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": prompt_tokens + completion_tokens,
        }

        model_name = str(data.get("model") or use_model)
        timing_ms = int((perf_counter() - start) * 1000)
        return LLMResult(content=content, model=model_name, usage=usage, timing_ms=timing_ms)

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 256,
        keep_alive: str = "30m",
        num_ctx: int = 2048,
    ) -> AsyncIterator[dict[str, object]]:
        use_model = model or self.default_model
        payload = {
            "model": use_model,
            "messages": messages,
            "stream": True,
            "keep_alive": keep_alive,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
                "num_ctx": num_ctx,
            },
        }

        start = perf_counter()

        try:
            async with httpx.AsyncClient(timeout=self.timeout_sec) as client:
                async with client.stream("POST", f"{self.base_url}/api/chat", json=payload) as response:
                    if response.status_code != 200:
                        detail = await response.aread()
                        text = detail.decode("utf-8", errors="ignore")
                        raise LLMServiceError(f"本地模型调用失败：HTTP {response.status_code} {text}".strip())

                    async for line in response.aiter_lines():
                        if not line:
                            continue

                        try:
                            chunk = json.loads(line)
                        except json.JSONDecodeError:
                            continue

                        error_msg = chunk.get("error")
                        if error_msg:
                            raise LLMServiceError(str(error_msg))

                        message = chunk.get("message") if isinstance(chunk, dict) else None
                        delta = ""
                        if isinstance(message, dict):
                            delta = str(message.get("content", "") or "")

                        done = bool(chunk.get("done", False))
                        model_name = str(chunk.get("model") or use_model)

                        if done:
                            prompt_tokens = int(chunk.get("prompt_eval_count", 0) or 0)
                            completion_tokens = int(chunk.get("eval_count", 0) or 0)
                            usage = {
                                "prompt_tokens": prompt_tokens,
                                "completion_tokens": completion_tokens,
                                "total_tokens": prompt_tokens + completion_tokens,
                            }
                            yield {
                                "delta": delta,
                                "done": True,
                                "model": model_name,
                                "usage": usage,
                                "timing": {
                                    "llm_ms": int((perf_counter() - start) * 1000),
                                },
                            }
                            break

                        if delta:
                            yield {
                                "delta": delta,
                                "done": False,
                                "model": model_name,
                            }
        except LLMServiceError:
            raise
        except Exception as exc:
            raise LLMServiceError(f"无法连接本地模型服务（Ollama）：{exc}") from exc
