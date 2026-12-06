from __future__ import annotations

import asyncio
import hmac
import os
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from starlette.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.analyzer import (
    DEFAULT_MIN_OVERALL_DIMENSION_MM,
    MAX_FILE_BYTES,
    AnalysisSettings,
    analyze_mesh,
)


def _build_volume_from_environment() -> tuple[float, float, float]:
    value = os.getenv("PRINTER_BUILD_VOLUME_MM", "220,220,250")
    try:
        dimensions = tuple(float(part.strip()) for part in value.split(","))
    except ValueError as error:
        raise ValueError(
            "PRINTER_BUILD_VOLUME_MM must contain three comma-separated numbers."
        ) from error
    if len(dimensions) != 3:
        raise ValueError(
            "PRINTER_BUILD_VOLUME_MM must contain three comma-separated numbers."
        )
    return dimensions


settings = AnalysisSettings(
    build_volume_mm=_build_volume_from_environment(),
    max_overhang_angle_degrees=float(os.getenv("MAX_OVERHANG_ANGLE_DEGREES", "45")),
    min_overall_dimension_mm=float(
        os.getenv("MIN_OVERALL_DIMENSION_MM", str(DEFAULT_MIN_OVERALL_DIMENSION_MM))
    ),
)
max_concurrent_analyses = int(os.getenv("MAX_CONCURRENT_ANALYSES", "2"))
if max_concurrent_analyses < 1:
    raise ValueError("MAX_CONCURRENT_ANALYSES must be at least 1.")
analysis_slots = asyncio.Semaphore(max_concurrent_analyses)
max_request_body_bytes = MAX_FILE_BYTES + 64 * 1024

app = FastAPI(
    title="KD Prints Printability Service",
    version="0.1.0",
    description="First-pass rule-based STL/OBJ mesh analysis for the KD Prints platform.",
)


class RequestBodyTooLarge(Exception):
    pass


def _service_key_error(provided_key: str | None) -> tuple[int, str] | None:
    expected_key = os.getenv("AI_SERVICE_API_KEY", "")
    if len(expected_key) < 32:
        return 503, "Analysis service authentication is not configured with a sufficiently strong key."
    if not provided_key or not hmac.compare_digest(provided_key, expected_key):
        return 401, "Invalid analysis service credentials."
    return None


async def _try_acquire_analysis_slot() -> bool:
    if analysis_slots.locked():
        return False
    await analysis_slots.acquire()
    return True


class AnalysisRequestGuard:
    def __init__(self, application):
        self.application = application

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != "/analyze":
            await self.application(scope, receive, send)
            return

        headers = dict(scope["headers"])
        key_error = _service_key_error(
            headers.get(b"x-service-key", b"").decode("latin-1") or None
        )
        if key_error:
            status, detail = key_error
            await JSONResponse({"detail": detail}, status_code=status)(scope, receive, send)
            return

        content_length = headers.get(b"content-length")
        if content_length:
            try:
                body_size = int(content_length)
            except ValueError:
                await JSONResponse(
                    {"detail": "Invalid Content-Length header."}, status_code=400
                )(scope, receive, send)
                return
            if body_size > max_request_body_bytes:
                await JSONResponse(
                    {"detail": "The request exceeds the upload limit."}, status_code=413
                )(scope, receive, send)
                return

        if not await _try_acquire_analysis_slot():
            await JSONResponse(
                {"detail": "The analysis service is busy. Please try again shortly."},
                status_code=429,
                headers={"Retry-After": "5"},
            )(scope, receive, send)
            return

        received_size = 0

        async def receive_limited():
            nonlocal received_size
            message = await receive()
            if message["type"] == "http.request":
                received_size += len(message.get("body", b""))
                if received_size > max_request_body_bytes:
                    raise RequestBodyTooLarge
            return message

        try:
            await self.application(scope, receive_limited, send)
        except RequestBodyTooLarge:
            await JSONResponse(
                {"detail": "The request exceeds the upload limit."}, status_code=413
            )(scope, receive, send)
        finally:
            analysis_slots.release()


app.add_middleware(AnalysisRequestGuard)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/analyze")
async def analyze(
    model: Annotated[UploadFile, File(description="STL or OBJ model, maximum 25 MB")]
) -> dict:
    filename = model.filename or ""
    try:
        contents = await model.read(MAX_FILE_BYTES + 1)
    finally:
        await model.close()

    if len(contents) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="The model exceeds the 25 MB upload limit.")

    try:
        return await run_in_threadpool(analyze_mesh, contents, filename, settings)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
