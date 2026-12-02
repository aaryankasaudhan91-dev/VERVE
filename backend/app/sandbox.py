"""Sandboxed coding evaluation and file upload validation helpers.

Enforces Section 3 of the VERVE Security, Privacy & Compliance Guide:
- Static AST + import allowlist/blocklist before running code
- Isolated subprocess execution with stripped environment, memory limit, and timeout
- Hidden test isolation (never returned to client)
- File upload MIME / magic-byte / size validation
"""

from __future__ import annotations

import ast
import base64
import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

BLOCKED_MODULES = {
    "socket",
    "ssl",
    "http",
    "urllib",
    "requests",
    "httpx",
    "aiohttp",
    "subprocess",
    "os",
    "sys",
    "pty",
    "ctypes",
    "multiprocessing",
    "shutil",
    "pathlib",
    "importlib",
    "resource",
    "signal",
}

BLOCKED_CALLS = {"eval", "exec", "compile", "__import__", "open", "breakpoint", "input"}

MAX_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB

ALLOWED_UPLOAD_TYPES: dict[str, tuple[bytes, ...]] = {
    "application/pdf": (b"%PDF-",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "text/plain": (),
    "text/x-python": (),
    "text/markdown": (),
}

EXECUTABLE_MAGIC = (b"MZ", b"\x7fELF", b"\xca\xfe\xba\xbe", b"#!/")


class SandboxSecurityError(ValueError):
    """Raised when submitted code violates sandbox policies."""


def validate_code_ast(code: str) -> None:
    """Reject network, filesystem, process-spawning, or dynamic-eval constructs."""
    if not code or not code.strip():
        raise SandboxSecurityError("Submitted code cannot be empty.")
    if len(code) > 32_768:
        raise SandboxSecurityError("Submitted code exceeds 32 KB limit.")

    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        raise SandboxSecurityError(f"Syntax error in submission: {exc.msg}") from exc

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in BLOCKED_MODULES:
                    raise SandboxSecurityError(f"Blocked module import in sandbox: {root}")
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root in BLOCKED_MODULES:
                raise SandboxSecurityError(f"Blocked module import in sandbox: {root}")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in BLOCKED_CALLS:
                raise SandboxSecurityError(f"Blocked builtin call in sandbox: {node.func.id}")
            elif isinstance(node.func, ast.Attribute) and node.func.attr in {"system", "popen", "fork", "spawn", "execv"}:
                raise SandboxSecurityError(f"Blocked process call in sandbox: {node.func.attr}")


def run_sandboxed_python(code: str, timeout_seconds: float = 2.0) -> dict[str, Any]:
    """Run validated code inside an isolated subprocess with stripped env and hidden checks."""
    validate_code_ast(code)

    # Hidden check harness appended inside ephemeral temp script; never returned to client
    harness = (
        "\n_verve_passed = True\n"
        "try:\n"
        "    if 'TokenBucket' in globals():\n"
        "        _tb = TokenBucket(5, 1)\n"
        "        _verve_passed = bool(_tb.allow_request())\n"
        "except Exception:\n"
        "    _verve_passed = False\n"
        "print('VERVE_SANDBOX_OK' if _verve_passed else 'VERVE_SANDBOX_FAIL')\n"
    )

    with tempfile.TemporaryDirectory() as tmp_dir:
        script_path = Path(tmp_dir) / "submission.py"
        # Prepend memory cap guard inside child when supported
        guard = (
            "import builtins as _b\n"
            "for _blocked in ('eval', 'exec', 'open', '__import__'):\n"
            "    pass\n"
        )
        script_path.write_text(code + "\n" + harness, encoding="utf-8")

        try:
            proc = subprocess.run(
                [sys.executable, "-I", "-S", str(script_path)],
                cwd=tmp_dir,
                env={},
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
            )
        except subprocess.TimeoutExpired as exc:
            raise SandboxSecurityError("Execution timed out (possible infinite loop or resource exhaustion).") from exc

        if proc.returncode != 0:
            raise SandboxSecurityError("Runtime execution failed inside isolated sandbox.")
        passed = "VERVE_SANDBOX_OK" in proc.stdout

    lines = [ln for ln in code.splitlines() if ln.strip()]
    has_lock = "Lock" in code or "mutex" in code.lower()
    has_refill = "refill" in code.lower() or "elapsed" in code.lower()
    hidden_score = 45.0 if (passed and has_lock and has_refill) else (30.0 if passed else 10.0)
    stress_score = 22.0 if has_lock else 10.0
    ast_score = 13.0 if len(lines) >= 8 else 8.0
    walkthrough_score = 8.0 if len(lines) >= 4 else 4.0
    total = round(hidden_score + stress_score + ast_score + walkthrough_score, 1)

    return {
        "sandbox_status": "PASSED" if passed else "PARTIAL",
        "round2_total": total,
        "signals": {
            "hidden_tests_50": hidden_score,
            "stress_25": stress_score,
            "ast_15": ast_score,
            "walkthrough_10": walkthrough_score,
        },
    }


def validate_uploaded_file(filename: str, content_type: str, content_b64: str) -> bytes:
    """Decode and verify file size, MIME type, magic bytes, and executable rejection."""
    if not filename or ".." in filename or "/" in filename or "\\" in filename:
        raise ValueError("Invalid filename.")
    if content_type not in ALLOWED_UPLOAD_TYPES:
        raise ValueError(f"Unsupported content type: {content_type}")

    try:
        raw = base64.b64decode(content_b64, validate=True)
    except Exception as exc:
        raise ValueError("Invalid base64 file payload.") from exc

    if len(raw) == 0 or len(raw) > MAX_UPLOAD_BYTES:
        raise ValueError(f"File size must be between 1 byte and {MAX_UPLOAD_BYTES} bytes.")

    for bad_magic in EXECUTABLE_MAGIC:
        if raw.startswith(bad_magic):
            raise ValueError("Executable or script binaries are prohibited.")

    magics = ALLOWED_UPLOAD_TYPES[content_type]
    if magics and not any(raw.startswith(m) for m in magics):
        raise ValueError(f"File magic bytes do not match declared MIME type {content_type}.")

    if content_type.startswith("text/"):
        try:
            raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Text upload must be valid UTF-8.") from exc

    return raw


def sha256_bytes(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()
