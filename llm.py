from __future__ import annotations

import json
import os
import random
import threading
import urllib.request

REPO = os.environ.get("SS_LLAMA_REPO", "meta-llama/Llama-3.2-1B-Instruct")
HTTP_URL = os.environ.get("SS_LLAMA_URL", "http://localhost:8080/v1/chat/completions")
MODEL_NAME = os.environ.get("SS_LLAMA_MODEL", "Llama-3.2-1B-Instruct")
USE_LLM = os.environ.get("SS_LLM", "1") == "1"
CHAT_TIMEOUT = float(os.environ.get("SS_LLM_TIMEOUT", "30"))

_pipe = None
_failed = False
_lock = threading.Lock()

# Wrap with @spaces.GPU when running on ZeroGPU; fall through gracefully otherwise.
try:
    import spaces
    _GPU = spaces.GPU
except ImportError:
    def _GPU(fn, *args, **kwargs):  # type: ignore[misc]
        return fn


def available() -> bool:
    return USE_LLM and (_load() is not None or _http_ok())


def _http_ok() -> bool:
    try:
        urllib.request.urlopen(HTTP_URL.replace("/v1/chat/completions", "/health"), timeout=1)
        return True
    except Exception:
        return False


def _load():
    global _pipe, _failed
    if _pipe is not None or _failed or not USE_LLM:
        return _pipe
    with _lock:
        if _pipe is not None or _failed:
            return _pipe
        try:
            import torch
            from transformers import pipeline

            device = "cuda" if torch.cuda.is_available() else "cpu"
            dtype = torch.float16 if device == "cuda" else torch.float32
            _pipe = pipeline(
                "text-generation",
                model=REPO,
                torch_dtype=dtype,
                device_map="auto",
            )
            print(f"[llm] loaded {REPO} on {device}", flush=True)
        except Exception as exc:
            print(f"[llm] in-process unavailable: {exc}", flush=True)
            _failed = True
    return _pipe


def warmup():
    pipe = _load()
    if pipe is not None:
        try:
            _infer([{"role": "user", "content": "hi"}], temperature=1.0, max_tokens=1)
            print("[llm] warmup complete", flush=True)
        except Exception as exc:
            print(f"[llm] warmup skipped: {exc}", flush=True)


@_GPU
def _infer(messages: list, temperature: float, max_tokens: int) -> str:
    """GPU-decorated inference; runs on A100 slice when ZeroGPU is active."""
    pipe = _load()
    if pipe is not None:
        out = pipe(
            messages,
            max_new_tokens=max_tokens,
            temperature=temperature,
            do_sample=temperature > 0,
        )
        # transformers pipeline appends the assistant turn to the messages list
        text = out[0]["generated_text"][-1]["content"]
        if "</think>" in text:
            text = text.split("</think>")[-1]
        return text.strip()

    # HTTP fallback (local llama.cpp server or similar)
    payload = {
        "model": MODEL_NAME,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    req = urllib.request.Request(
        HTTP_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        return json.loads(resp.read().decode("utf-8"))["choices"][0]["message"]["content"]


def chat(messages, temperature=0.7, max_tokens=120, timeout=None) -> str:
    if not USE_LLM:
        raise RuntimeError("LLM disabled")
    timeout = CHAT_TIMEOUT if timeout is None else timeout
    box: dict = {}

    def run():
        try:
            box["out"] = _infer(messages, temperature, max_tokens)
        except Exception as exc:
            box["err"] = exc

    t = threading.Thread(target=run, daemon=True)
    t.start()
    t.join(timeout)
    if t.is_alive():
        raise TimeoutError(f"llm.chat exceeded {timeout}s")
    if "err" in box:
        raise box["err"]
    return box["out"]
