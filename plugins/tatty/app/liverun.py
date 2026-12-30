#!/usr/bin/env python3
"""What is answering now, written where every Tatty server can see it, and checked against the process doing it.

One file a run in a folder (the server uses <home>/chats/running/): <key>.json, a JSON object:

    {"key", "kind": turn|merge|terminal, "chat": "c-...", "brainstorm": [name, part(, "thread")],
     "server": pid, "serverMark", "window", "pid", "pidMark", "started", "step"}

server is the Tatty server doing the run (none for a terminal: the terminal writes its own file), pid the process
doing the work (claude, or the shell in the terminal; none until it has started). A *Mark is the process's start time,
so a pid used again by another process after a restart isn't taken for it.

A run's word comes from these, not from a server's memory, so a Tatty that was closed part-way (or a PC that
restarted) leaves nothing that looks busy, and two Tatty windows on the same files agree on what is running. A file
whose server or process has gone is removed the next time it is read. Only the server that wrote a run removes it
when the run ends (clear with server)."""
import contextlib
import json
import os
import re
import time
from pathlib import Path

KEY = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
TERMINAL_START = 30  # seconds a terminal has to start and name its shell before its file counts as left over

if os.name == "nt":
    import ctypes
    from ctypes import wintypes

    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _k32.OpenProcess.restype = wintypes.HANDLE
    _k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _k32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    _k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(wintypes.FILETIME)] * 4
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]


def proc_mark(pid):
    """While a process runs: its start time in seconds (on Windows; 0.0 where that can't be read). None once it has
    ended, or when there is no such process."""
    try:
        pid = int(pid)
    except (TypeError, ValueError):
        return None
    if pid <= 0:
        return None
    if os.name == "nt":
        h = _k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return 0.0 if ctypes.get_last_error() == 5 else None  # (access denied: it is there, someone else's)
        try:
            code = wintypes.DWORD()
            if not _k32.GetExitCodeProcess(h, ctypes.byref(code)) or code.value != 259:  # STILL_ACTIVE
                return None
            made, gone, kern, user = (wintypes.FILETIME() for _ in range(4))
            if not _k32.GetProcessTimes(h, ctypes.byref(made), ctypes.byref(gone), ctypes.byref(kern), ctypes.byref(user)):
                return 0.0
            return ((made.dwHighDateTime << 32) | made.dwLowDateTime) / 1e7
        finally:
            _k32.CloseHandle(h)
    try:
        os.kill(pid, 0)
    except PermissionError:
        return 0.0
    except OSError:
        return None
    return 0.0


def alive(pid, mark=None):
    """True while the process runs and, given its mark, is the same process (not a pid taken again since)."""
    now = proc_mark(pid)
    if now is None:
        return False
    return not (mark and now and abs(float(mark) - now) > 2)


def _path(folder, key):
    if not KEY.match(str(key)):
        raise ValueError(f"not a run key: {key!r}")
    return Path(folder) / f"{key}.json"


def write(folder, key, info):
    Path(folder).mkdir(parents=True, exist_ok=True)
    p = _path(folder, key)
    tmp = p.with_name(f"{p.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps({**info, "key": key}), encoding="utf-8")
    os.replace(tmp, p)


def update(folder, key, server, **more):
    """Add to a run this server holds (nothing when another holds it, or it has gone)."""
    got = read(folder, key)
    if got is not None and got.get("server") == server:
        with contextlib.suppress(OSError):
            write(folder, key, {**got, **more})


def read(folder, key):
    try:
        got = json.loads(_path(folder, key).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return got if isinstance(got, dict) else None


def clear(folder, key, server=None):
    """Remove a run: given server, only when that server holds it (a run that took its place stays)."""
    got = read(folder, key)
    if got is None or (server is not None and got.get("server") != server):
        return
    with contextlib.suppress(OSError):
        _path(folder, key).unlink()


def state(info, now=None):
    """What a run file says now: "running", "ended" (its process has ended but the server that started it is still
    there, and hasn't let go of it), or "gone" (left over: its server, or for a terminal its shell, isn't running)."""
    now = time.time() if now is None else now
    if info.get("server") and not alive(info["server"], info.get("serverMark")):
        return "gone"
    if info.get("pid"):
        if alive(info["pid"], info.get("pidMark")):
            return "running"
        return "ended" if info.get("server") else "gone"
    if not info.get("server"):
        return "gone"
    if info.get("kind") == "terminal" and now - float(info.get("started") or 0) > TERMINAL_START:
        return "gone"  # (opened, but the terminal never named its shell)
    return "running"


def live(folder, key):
    """The run under this key with its "state", or None (a left-over one is removed)."""
    got = read(folder, key)
    if got is None:
        return None
    st = state(got)
    if st == "gone":
        with contextlib.suppress(OSError):
            _path(folder, key).unlink()
        return None
    return {**got, "state": st}


def every(folder):
    """Every run in the folder that is still there, each with its "state" (left-over ones are removed)."""
    out = []
    with contextlib.suppress(OSError):
        for p in sorted(Path(folder).glob("*.json")):
            got = live(folder, p.stem) if KEY.match(p.stem) else None
            if got:
                out.append(got)
    return out
