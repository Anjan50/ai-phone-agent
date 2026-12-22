import asyncio
import contextlib
import logging
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from .accounts import Accounts, Guard
from .config import ROOT, Settings, get_settings
from .routes import api, dashboard, twilio
from .service import Service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger(__name__)
HEADERS = {
    "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY"}


def create_app(settings: Settings | None = None, service: Service | None = None) -> FastAPI:
    settings = settings or get_settings()
    if len(settings.secret_key) < 32 or len(settings.admin_password) < 8:
        raise SystemExit("Set SECRET_KEY (32+ characters) and ADMIN_PASSWORD (8+) in .env. "
                         "`python -m app.cli init` creates one for you.")
    service = service or Service(settings)

    async def tidy():
        while True:
            try:
                n = await asyncio.to_thread(service.store.close_abandoned,
                                            timedelta(seconds=max(settings.max_call_seconds, 1800) + 3600))
                if n:
                    log.warning("closed %d calls that never finished", n)
                if n := await asyncio.to_thread(service.wipe_expired):
                    log.info("removed %d old recordings and transcripts", n)
            except Exception:
                log.exception("tidy-up failed")
            await asyncio.sleep(300)

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI):
        tasks = [asyncio.create_task(tidy())]
        if "ollama" in settings.llm_provider or settings.stt_provider == "whisper":
            tasks.append(asyncio.create_task(service.warm_up()))
        yield
        for t in tasks:
            t.cancel()

    app = FastAPI(title="AI phone agent", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.service, app.state.live = service, set()
    app.state.accounts, app.state.guard = Accounts(service.db), Guard()
    app.add_middleware(SessionMiddleware, secret_key=settings.secret_key, https_only=settings.cookie_secure,
                       same_site="lax", max_age=7 * 24 * 3600)
    app.mount("/static", StaticFiles(directory=ROOT / "app" / "static"), name="static")
    app.include_router(twilio.router)
    app.include_router(api.router)
    app.include_router(dashboard.router)

    @app.exception_handler(dashboard.LoginNeeded)
    async def to_login(request: Request, _):
        return RedirectResponse("/login", 303)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        r = await call_next(request)
        r.headers.update(HEADERS)
        if settings.cookie_secure:
            r.headers["Strict-Transport-Security"] = "max-age=31536000"
        if not request.url.path.startswith("/static"):
            r.headers["Cache-Control"] = "no-store"  # pages hold callers' personal details
        return r

    @app.get("/healthz")
    async def healthz():
        try:
            await asyncio.wait_for(asyncio.to_thread(service.db.ping), 3)
        except Exception:
            log.exception("health check: database unreachable")
            return JSONResponse({"ok": False}, 503)
        return {"ok": True, "live_calls": len(app.state.live)}

    return app
