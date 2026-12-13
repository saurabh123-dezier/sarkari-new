"""Local static + Gemini proxy server for the Sarkari portal.

Serves static HTML/CSS/JS files and exposes POST /api/gemini so visitors
never need to enter or see a Gemini API key.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import socket
import sys
import urllib.error
import urllib.request

# Prefer IPv4 when reachable so unreachable IPv6 routes don't stall API calls.
_orig_getaddrinfo = socket.getaddrinfo


def _ipv4_first_getaddrinfo(*args, **kwargs):
    results = _orig_getaddrinfo(*args, **kwargs)
    return sorted(results, key=lambda item: 0 if item[0] == socket.AF_INET else 1)


socket.getaddrinfo = _ipv4_first_getaddrinfo

BASE_DIR = Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", "8765"))
GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1/interactions"
GEMINI_MODELS = [
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-4-argon",
]


def load_api_key() -> str:
    """Read GEMINI_API_KEY from environment or local .env file."""
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key and env_key != "YOUR_GEMINI_API_KEY_HERE":
        return env_key

    env_file = BASE_DIR / ".env"
    if env_file.is_file():
        for raw_line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "GEMINI_API_KEY":
                val = v.strip().strip('"').strip("'")
                if val and val != "YOUR_GEMINI_API_KEY_HERE":
                    return val
    return ""


def should_fallback(status_code: int, message: str) -> bool:
    msg = (message or "").lower()
    if status_code in (401, 403) or "api key" in msg:
        return False
    return status_code in (404, 429, 500, 502, 503, 504) or any(
        token in msg
        for token in (
            "high demand",
            "overloaded",
            "unavailable",
            "try again",
            "capacity",
            "resource exhausted",
            "model",
            "no longer available",
        )
    )


def extract_interaction_text(payload: dict) -> str:
    steps = payload.get("steps")
    if isinstance(steps, list):
        parts = []
        for step in steps:
            if isinstance(step, dict) and step.get("type") == "model_output":
                for item in step.get("content") or []:
                    if isinstance(item, dict) and item.get("type") == "text" and isinstance(item.get("text"), str):
                        parts.append(item["text"])
        if parts:
            return "".join(parts).strip()

    outputs = payload.get("outputs")
    if isinstance(outputs, list):
        parts = []
        for out in outputs:
            if not isinstance(out, dict):
                continue
            if out.get("type") == "text" and isinstance(out.get("text"), str):
                parts.append(out["text"])
            elif isinstance(out.get("content"), list):
                for item in out["content"]:
                    if isinstance(item, dict) and item.get("type") == "text" and isinstance(item.get("text"), str):
                        parts.append(item["text"])
        if parts:
            return "".join(parts).strip()

    return ""


def _post_gemini_with_fallback(
    api_key: str,
    build_body_fn,
    endpoint_url: str = GEMINI_INTERACTIONS_URL,
) -> tuple[str, str]:
    last_error = None
    for model in GEMINI_MODELS:
        body = build_body_fn(model)
        if model.startswith("gemini-4-"):
            body["generation_config"] = {"thinking_level": "low"}

        req = urllib.request.Request(
            endpoint_url,
            data=json.dumps(body).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
                "Api-Revision": "2026-05-20",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
            payload = raw[0] if isinstance(raw, list) and raw else raw
            if payload.get("status") == "failed" and payload.get("errors"):
                err_msg = payload["errors"][0].get("message") or "Interaction failed"
                raise RuntimeError(err_msg)
            raw_text = extract_interaction_text(payload)
            if not raw_text:
                raise RuntimeError("Empty response from Gemini")
            return raw_text, model
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="ignore")
            err_msg = f"HTTP {exc.code}"
            try:
                parsed = json.loads(err_body)
                first = parsed[0] if isinstance(parsed, list) and parsed else parsed
                err_msg = (
                    first.get("error", {}).get("message")
                    or (first.get("errors") or [{}])[0].get("message")
                    or err_msg
                )
            except Exception:
                pass
            last_error = (exc.code, err_msg)
            if not should_fallback(exc.code, err_msg):
                raise RuntimeError(err_msg) from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(
                f"Network/DNS error ({exc.reason}). Internet connection check karein."
            ) from exc
        except Exception as exc:
            last_error = (500, str(exc))
            if not should_fallback(500, str(exc)):
                raise

    raise RuntimeError(last_error[1] if last_error else "Gemini request failed")


def call_gemini_interactions(api_key: str, query: str, catalog: list) -> dict:
    system_instruction = (
        "You are the Smart AI Search assistant for an Indian Government Jobs, Results, and Admit Cards portal. "
        "Answer the user question concisely in the same language style (Hindi/Hinglish or English). "
        "Use the provided portal catalog to recommend relevant links. Only include href values that exist verbatim in the catalog. "
        "Always remind users briefly to verify final dates and details on the official department website. "
        'Return valid JSON matching {"answer":"...","matches":[{"href":"...","reason":"..."}]}.'
    )
    user_input = f"PORTAL CATALOG:\n{json.dumps(catalog, ensure_ascii=False)}\n\nUSER QUERY: {query}"

    def build_body(model: str) -> dict:
        return {
            "model": model,
            "store": False,
            "system_instruction": system_instruction,
            "input": user_input,
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": {
                    "type": "object",
                    "properties": {
                        "answer": {"type": "string"},
                        "matches": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "href": {"type": "string"},
                                    "reason": {"type": "string"},
                                },
                                "required": ["href", "reason"],
                            },
                        },
                    },
                    "required": ["answer", "matches"],
                },
            },
        }

    raw_text, model = _post_gemini_with_fallback(
        api_key,
        build_body,
        endpoint_url=GEMINI_INTERACTIONS_URL,
    )
    return {"raw_text": raw_text, "model": model}


class PortalHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def send_json(self, status_code: int, payload: dict) -> None:
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def _is_blocked_path(self) -> bool:
        clean_path = self.path.split("?", 1)[0].split("#", 1)[0]
        parts = [p for p in clean_path.split("/") if p]
        return any(p.startswith(".") or p.lower().endswith(".py") for p in parts)

    def do_GET(self) -> None:
        if self._is_blocked_path():
            self.send_error(403, "Forbidden")
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        if self._is_blocked_path():
            self.send_error(403, "Forbidden")
            return
        super().do_HEAD()

    def end_headers(self) -> None:
        clean_path = self.path.split("?", 1)[0].lower()
        if clean_path.endswith((".html", ".css", ".js")) or clean_path == "/":
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_POST(self) -> None:
        clean_path = self.path.split("?", 1)[0]
        if clean_path != "/api/gemini":
            self.send_json(404, {"error": "NOT_FOUND", "message": "Endpoint not found"})
            return

        api_key = load_api_key()
        if not api_key:
            self.send_json(
                503,
                {
                    "error": "MISSING_SERVER_KEY",
                    "message": "Server Gemini API key configure nahi hai.",
                },
            )
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 512_000:
            self.send_json(400, {"error": "BAD_REQUEST", "message": "Invalid request body"})
            return

        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self.send_json(400, {"error": "BAD_JSON", "message": "Invalid JSON"})
            return

        query = str(body.get("query") or "").strip()
        catalog = body.get("catalog")
        if not query or not isinstance(catalog, list):
            self.send_json(400, {"error": "INVALID_INPUT", "message": "Query is required"})
            return

        try:
            result = call_gemini_interactions(api_key, query, catalog[:120])
            self.send_json(200, result)
        except Exception as exc:
            self.send_json(502, {"error": "GEMINI_ERROR", "message": str(exc)})

    def log_message(self, format: str, *args) -> None:
        sys.stderr.write(f"[portal] {self.address_string()} - {format % args}\n")


if __name__ == "__main__":
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), PortalHandler)
    print(f"Serving Sarkari portal on http://localhost:{PORT}", flush=True)
    httpd.serve_forever()
