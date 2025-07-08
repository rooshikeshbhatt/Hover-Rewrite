# backend/app.py

import os
import time
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from google import genai
from google.genai import types
from dotenv import load_dotenv

from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.middleware import SlowAPIMiddleware
from slowapi.errors import RateLimitExceeded

# ─── Load environment ────────────────────────────────────────────────────────
load_dotenv()
API_KEY = os.getenv("GEMINI_API_KEY")
if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY not set in .env")

# ─── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("hover-rewrite")
# ─── Silence noisy libraries ─────────────────────────────────────────
logging.getLogger("google_genai.models").setLevel(logging.WARNING)
logging.getLogger("httpx").setLevel(logging.WARNING)

# ─── Configure Gemini client ─────────────────────────────────────────────────
client = genai.Client(api_key=API_KEY)

# ─── FastAPI + Rate Limiter ─────────────────────────────────────────────────
app = FastAPI(title="Hover-Rewrite Interactive Stream", version="1.0.0")
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)

@app.get("/ping")
async def ping():
    return {"status": "ok", "message": "Hover-Rewrite backend is running"}

@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(status_code=429,
                        content={"detail": "Rate limit exceeded. Try again later."})

# at top, grab once
APP_ENV = os.getenv("APP_ENV", "development")

# ─── CORS ────────────────────────────────────────────────────────────────────
origins = (
    ["*"] if os.getenv("APP_ENV", "development") == "development"
    else os.getenv("ALLOWED_ORIGINS", "").split(",")
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["POST"],
    allow_headers=["*"],
)

# ─── Request schema ──────────────────────────────────────────────────────────
class RewriteRequest(BaseModel):
    instruction: str
    text: str

# ─── Prompt builder ──────────────────────────────────────────────────────────
SYSTEM_PROMPT = (
    "You are an expert editor—clear, concise, and engaging.\n"
    "Match or slightly exceed the original length (up to +25%), but never truncate a sentence; always end on a full sentence boundary.\n"
    "Preserve the original voice (first/second/third person) unless the instruction says to change it.\n"
    "Only output the rewritten text; do not add any commentary.\n\n"
)


def make_prompt(instruction: str, text: str) -> str:
    return (
        SYSTEM_PROMPT
        + f"Instruction: {instruction}\n"
        + f"Original Text: {text}\n\n"
        + "Rewritten Text:"
    )

# ─── Helper: snap to last full sentence ──────────────────────────────────────
def finish_complete_sentence(txt: str) -> str:
    if not txt or txt[-1] in ".?!":
        return txt
    cut = max(txt.rfind("."), txt.rfind("!"), txt.rfind("?"))
    return txt[: cut + 1] if cut != -1 else txt

# ─── Interactive streaming endpoint ─────────────────────────────────────────
@app.post("/rewrite/stream")
@limiter.limit("5/minute;20/day")
async def rewrite_stream(req: RewriteRequest, request: Request):
    start_ts = time.time()
    logger.info(f"→ [/rewrite/stream] start | instr_len={len(req.instruction)} txt_len={len(req.text)}")
    instr = req.instruction.strip()
    txt   = req.text.strip()
    
    # Input length validation
    if not instr or not txt:
        raise HTTPException(400, "Instruction and text required.")
    if len(instr) > 500:
        raise HTTPException(
            status_code=413,
            detail="Instruction too long (max 500 characters)."
        )
    if len(txt) > 15000:
        raise HTTPException(
            status_code=413,
            detail="Text too long (max 15000 characters)."
        )

    # Build prompt & budget tokens to ±25% of original
    prompt     = make_prompt(instr, txt)
    input_tokens_est = int(len(txt) / 0.75)
    max_tokens = min(int(input_tokens_est * 1.25), 4000) # cap at 4000 tokens

    config = types.GenerateContentConfig(max_output_tokens=max_tokens)

    try:
        # Attempt to stream from the model
        stream = client.models.generate_content_stream(
            model="gemini-2.0-flash-lite",
            contents=prompt,
            config=config
        )

        # ─── Streaming response ────────────────────────────────────────────────
        async def full_stream_generator():
            out = ""

            # define a blocking collector
            def collect():
                nonlocal out
                try:
                    for chunk in stream:
                        if hasattr(chunk, "text") and chunk.text:
                            out += chunk.text
                except Exception as e:
                    logger.exception("❌ Error while receiving chunks from Gemini")
                    # This exception happens in a thread, can't raise HTTPException directly
                    # The client will see a truncated response.
                    out += "\n\n[ERROR: The model stream failed.]"


            # run that blocking loop off the event-loop
            await run_in_threadpool(collect)

            # now yield the single polished result
            yield finish_complete_sentence(out)

            # 📈 Log finish and elapsed time
            elapsed = time.time() - start_ts
            logger.info(f"← [/rewrite/stream] finish | {elapsed:.2f}s elapsed")

        return StreamingResponse(full_stream_generator(), media_type="text/plain")

    except Exception as e:
        logger.exception("Failed to start model stream (Gemini)")
        raise HTTPException(
            status_code=503,
            detail="Model backend error. Please try again."
        )

# ─── Run with Uvicorn ───────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    debug = os.getenv("APP_ENV", "development") == "development"
    uvicorn.run("app:app", host="0.0.0.0", port=int(os.getenv("PORT", 8000)), reload=debug)
