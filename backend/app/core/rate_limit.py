"""Small in-process login throttle (per email + client IP).

Good enough for a single backend process; put a shared store (e.g. Redis)
behind this interface if you run several workers.
"""
import time
from collections import defaultdict
from typing import Dict, List

from app.core.config import settings


class LoginThrottle:
    def __init__(self) -> None:
        self._failures: Dict[str, List[float]] = defaultdict(list)

    def _recent(self, key: str) -> List[float]:
        cutoff = time.monotonic() - settings.LOGIN_LOCKOUT_SECONDS
        recent = [t for t in self._failures.get(key, []) if t > cutoff]
        if recent:
            self._failures[key] = recent
        else:
            self._failures.pop(key, None)
        return recent

    def is_locked(self, key: str) -> bool:
        return len(self._recent(key)) >= settings.LOGIN_MAX_ATTEMPTS

    def record_failure(self, key: str) -> None:
        self._recent(key)
        self._failures[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)

    def clear(self) -> None:
        self._failures.clear()


login_throttle = LoginThrottle()
