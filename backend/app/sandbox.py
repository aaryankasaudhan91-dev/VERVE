"""Sandboxed coding evaluation and file upload validation helpers.

Enforces Section 3 of the VERVE Security, Privacy & Compliance Guide:
- Static AST + import allowlist before running code
- Subprocess execution with stripped environment and timeout
- File upload MIME / magic-byte / size validation
"""

from __future__ import annotations

import ast
import base64
import hashlib
import json
import secrets
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

ALLOWED_MODULES = {
    "bisect", "collections", "copy", "dataclasses", "datetime", "decimal", "enum", "fractions", "functools",
    "heapq", "itertools", "json", "math", "operator", "random", "re", "statistics", "string", "threading", "time", "typing",
}

BLOCKED_NAMES = {
    "eval", "exec", "compile", "__import__", "open", "breakpoint", "input", "getattr", "setattr", "delattr",
    "globals", "locals", "vars", "exit", "quit", "help", "__builtins__", "__loader__", "__spec__",
}

# Standard modules that allowed modules carry inside them (typing.sys, json.codecs and so on)
BLOCKED_ATTRS = {"sys", "os", "io", "codecs", "builtins", "inspect", "importlib", "modules", "system", "popen", "fork", "spawn", "execv", "attrgetter", "methodcaller"}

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
        raise SandboxSecurityError(f"SyntaxError on line {exc.lineno}: {exc.msg}") from exc

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            roots = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            roots = [node.module or ""]
            for alias in node.names:
                if alias.name in BLOCKED_ATTRS or alias.name.startswith("_") or alias.name == "*":
                    raise SandboxSecurityError(f"'{alias.name}' cannot be imported here.")
        else:
            roots = []
        for name in roots:
            if name not in ALLOWED_MODULES and name != "collections.abc":
                raise SandboxSecurityError(f"The module '{name}' cannot be used here.")
        if isinstance(node, ast.Name) and node.id in BLOCKED_NAMES:
            raise SandboxSecurityError(f"'{node.id}' cannot be used here.")
        if isinstance(node, ast.Attribute):
            on_self = isinstance(node.value, ast.Name) and node.value.id in ("self", "cls")
            if node.attr in BLOCKED_ATTRS or node.attr.startswith("__") or (node.attr.startswith("_") and not on_self):
                raise SandboxSecurityError(f"'.{node.attr}' cannot be used here.")


def run_function_tests(code: str, func: str, tests: list[list[Any]], timeout_seconds: float = 4.0) -> list[dict[str, Any]]:
    """Call `func` once per test in a separate process. Each outcome has "got" or "error"."""
    validate_code_ast(code)
    # The random tag keeps anything the student prints from being read as a result
    tag = secrets.token_hex(16)
    runner = (
        "import json, sys\n"
        "tag, func, tests, code = json.loads(sys.stdin.read())\n"
        "scope = {'__name__': 'submission'}\n"
        "def say(o): print(tag + json.dumps(o), flush=True)\n"
        "def line_of(e):\n"
        "    line, tb = None, e.__traceback__\n"
        "    while tb:\n"
        "        if tb.tb_frame.f_code.co_filename == 'submission': line = tb.tb_lineno\n"
        "        tb = tb.tb_next\n"
        "    return f' on line {line}' if line else ''\n"
        "try:\n"
        "    exec(compile(code, 'submission', 'exec'), scope)\n"
        "except BaseException as e:\n"
        "    say({'fatal': f'{type(e).__name__}{line_of(e)}: {e}'}); sys.exit()\n"
        "if not callable(scope.get(func)):\n"
        "    say({'fatal': f'Keep the function name {func}. The tests call it.'}); sys.exit()\n"
        "for args in tests:\n"
        "    try:\n"
        "        out = {'got': scope[func](*args)}\n"
        "        json.dumps(out)\n"
        "    except BaseException as e:\n"
        "        out = {'error': f'{type(e).__name__}{line_of(e)}: {e}'}\n"
        "    say(out)\n"
    )
    outcomes: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory() as tmp_dir:
        try:
            stdout = subprocess.run(
                [sys.executable, "-I", "-S", "-X", "utf8", "-c", runner],
                input=json.dumps([tag, func, tests, code]),
                cwd=tmp_dir, env={}, capture_output=True, text=True, encoding="utf-8", timeout=timeout_seconds,
            ).stdout
        except subprocess.TimeoutExpired as exc:
            raw = exc.stdout or b""
            stdout = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else raw
    for line in stdout.splitlines():
        if tag in line:
            outcomes.append(json.loads(line.split(tag, 1)[1]))
    if outcomes and "fatal" in outcomes[0]:
        raise SandboxSecurityError(outcomes[0]["fatal"])
    # Anything missing did not finish in time
    outcomes += [{"error": "Took too long. Check for a loop that never ends."}] * (len(tests) - len(outcomes))
    return outcomes[: len(tests)]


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
