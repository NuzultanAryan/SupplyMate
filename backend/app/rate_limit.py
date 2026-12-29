"""Rate limiter in-memory sederhana (sliding window, thread-safe) untuk endpoint sensitif."""
from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request, status


class RateLimiter:
    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, message: str = "Terlalu banyak permintaan. Coba lagi sebentar.") -> None:
        now = monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, message)
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


login_limiter = RateLimiter(max_requests=15, window_seconds=60)
register_limiter = RateLimiter(max_requests=10, window_seconds=60)
chat_limiter = RateLimiter(max_requests=20, window_seconds=60)
