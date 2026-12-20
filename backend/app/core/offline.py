"""Offline-strict socket egress guard for air-gapped verification."""

from __future__ import annotations

import ipaddress
import socket
import threading
from typing import Any

from app.core.exceptions import OfflineViolationError

_LOOPBACK_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})

_lock = threading.Lock()
_installed = False
_orig_socket_connect = socket.socket.connect
_orig_socket_connect_ex = socket.socket.connect_ex


def _is_loopback_address(address: Any) -> bool:
    if isinstance(address, tuple) and address:
        host = str(address[0]).strip()
        if host in _LOOPBACK_HOSTS:
            return True
        try:
            return ipaddress.ip_address(host).is_loopback
        except ValueError:
            return False
    if isinstance(address, str):
        return True  # Unix domain / AF_UNIX socket paths on local filesystem
    return False


def _guarded_connect(self: socket.socket, address: Any) -> Any:
    if not _is_loopback_address(address):
        host = address[0] if isinstance(address, tuple) and address else str(address)
        raise OfflineViolationError(str(host))
    return _orig_socket_connect(self, address)


def _guarded_connect_ex(self: socket.socket, address: Any) -> int:
    if not _is_loopback_address(address):
        host = address[0] if isinstance(address, tuple) and address else str(address)
        raise OfflineViolationError(str(host))
    return _orig_socket_connect_ex(self, address)


def enable_offline_strict_mode() -> None:
    """Block outbound non-loopback socket connections in-process."""
    global _installed
    with _lock:
        if not _installed:
            socket.socket.connect = _guarded_connect  # type: ignore[method-assign]
            socket.socket.connect_ex = _guarded_connect_ex  # type: ignore[method-assign]
            _installed = True


def disable_offline_strict_mode() -> None:
    """Restore original socket connect methods (intended for test cleanup)."""
    global _installed
    with _lock:
        if _installed:
            socket.socket.connect = _orig_socket_connect  # type: ignore[method-assign]
            socket.socket.connect_ex = _orig_socket_connect_ex  # type: ignore[method-assign]
            _installed = False


def is_offline_strict_enabled() -> bool:
    return _installed
