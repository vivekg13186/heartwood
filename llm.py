from __future__ import annotations

import json
import os
import random
import threading
import urllib.request

REPO = os.environ.get("SS_LLAMA_REPO", "bartowski/Llama-3.2-1B-Instruct-GGUF")
FILE = os.environ.get("SS_LLAMA_FILE", "Llama-3.2-1B-Instruct-Q4_K_M.gguf")
HTTP_URL = os.environ.get("SS_LLAMA_URL", "http://localhost:8080/v1/chat/completions")
MODEL_NAME = os.environ.get("SS_LLAMA_MODEL", "Llama-3.2-1B-Instruct")
USE_LLM = os.environ.get("SS_LLM", "1") == "1"


def _default_threads() -> int:
    try:
        n = len(os.sched_getaffinity(0))
    except (AttributeError, OSError):
        n = os.cpu_count() or 2
    return max(1, min(n, 4))


THREADS = int(os.environ.get("SS_LLAMA_THREADS", str(_default_threads())))
CHAT_TIMEOUT = float(os.environ.get("SS_LLM_TIMEOUT", "25"))

_llm = None
_failed = False
_lock = threading.Lock()
# llama.cpp contexts are NOT thread-safe: concurrent create_chat_completion
# calls on the same Llama object segfault the process (exit 139), so all
# inference is serialized through this lock.
_infer_lock = threading.Lock()


def available() -> bool:
    return USE_LLM and (_load() is not None or _http_ok())


def _http_ok() -> bool:
    try:
        urllib.request.urlopen(HTTP_URL.replace("/v1/chat/completions", "/health"), timeout=1)
        return True
    except Exception:
        return False


def _model_cache_dir():
    d = os.environ.get("SS_DATA_DIR")
    return os.path.join(d, "models") if d else None


def _load():
    global _llm, _failed
    if _llm is not None or _failed or not USE_LLM:
        return _llm
    with _lock:
        if _llm is not None or _failed:
            return _llm
        try:
            from llama_cpp import Llama
            from huggingface_hub import hf_hub_download
            cd = _model_cache_dir()
            if cd:
                os.makedirs(cd, exist_ok=True)
            path = hf_hub_download(repo_id=REPO, filename=FILE, cache_dir=cd)
            seed_env = os.environ.get("SS_LLAMA_SEED")
            seed = int(seed_env) if seed_env else random.randint(1, 2 ** 31 - 1)
            _llm = Llama(model_path=path, n_ctx=2048, n_threads=THREADS, seed=seed, verbose=False)
            print(f"[llm] loaded {FILE} (threads={THREADS}, seed={seed})", flush=True)
        except Exception as exc:
            print(f"[llm] in-process unavailable: {exc}")
            _failed = True
    return _llm


def warmup():
    llm = _load()
    if llm is not None:
        try:
            with _infer_lock:
                llm.create_chat_completion(messages=[{"role": "user", "content": "hi"}], max_tokens=1)
            print("[llm] warmup complete", flush=True)
        except Exception as exc:
            print(f"[llm] warmup skipped: {exc}")


def _chat_once(messages, temperature, max_tokens):
    llm = _load()
    if llm is not None:
        with _infer_lock:
            if os.environ.get("SS_LLAMA_SEED") is None:
                try:
                    llm.set_seed(random.randint(1, 2 ** 31 - 1))
                except Exception:
                    pass
            out = llm.create_chat_completion(messages=messages, temperature=temperature, max_tokens=max_tokens)
        return out["choices"][0]["message"]["content"]
    payload = {"model": MODEL_NAME, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}
    req = urllib.request.Request(HTTP_URL, data=json.dumps(payload).encode("utf-8"),
                                headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=90) as resp:
        return json.loads(resp.read().decode("utf-8"))["choices"][0]["message"]["content"]


def chat(messages, temperature=0.7, max_tokens=120, timeout=None) -> str:
    if not USE_LLM:
        raise RuntimeError("LLM disabled")
    timeout = CHAT_TIMEOUT if timeout is None else timeout
    box = {}

    def run():
        try:
            box["out"] = _chat_once(messages, temperature, max_tokens)
        except Exception as exc:
            box["err"] = exc

    t = threading.Thread(target=run, daemon=True)
    t.start(); t.join(timeout)
    if t.is_alive():
        raise TimeoutError(f"llm.chat exceeded {timeout}s")
    if "err" in box:
        raise box["err"]
    text = box["out"]
    if "</think>" in text:
        text = text.split("</think>")[-1]
    return text.strip()
