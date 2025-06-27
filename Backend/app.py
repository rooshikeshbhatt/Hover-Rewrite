# backend/main.py
import os
import time
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel

from google import genai                                # ← new SDK
from google.genai import types
from dotenv import load_dotenv
import language_tool_python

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

# ─── Configure Gemini client ─────────────────────────────────────────────────
client = genai.Client(api_key=API_KEY)

# ─── FastAPI + Rate Limiter ─────────────────────────────────────────────────
app = FastAPI(title="Hover-Rewrite API", version="1.0.0")
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)

@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"detail": "Rate limit exceeded. Try again later."}
    )

# ─── CORS ────────────────────────────────────────────────────────────────────
origins = (
    ["*"]
    if os.getenv("FLASK_ENV", "development") == "development"
    else os.getenv("ALLOWED_ORIGINS", "").split(",")
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["POST"],
    allow_headers=["*"],
)

# ─── Grammar/Spell Checker ───────────────────────────────────────────────────
tool = language_tool_python.LanguageTool("en-US")

# ─── Schemas ─────────────────────────────────────────────────────────────────
class RewriteRequest(BaseModel):
    instruction: str
    text: str

class RewriteResponse(BaseModel):
    rewrite: str

# ─── Helpers ─────────────────────────────────────────────────────────────────
SYSTEM_PROMPT = (
    "You are an expert editor—clear, concise, and engaging.\n"
    "Only output the rewritten text; do not add any commentary.\n\n"
)

def make_prompt(instruction: str, text: str) -> str:
    return (
        SYSTEM_PROMPT
        + f"Instruction: {instruction}\n"
        + f"Original Text: {text}\n\n"
        + "Rewritten Text:"
    )

def clean_text(txt: str) -> str:
    return tool.correct(txt)

# ─── Synchronous Rewrite Endpoint ────────────────────────────────────────────
@app.post("/rewrite", response_model=RewriteResponse)
@limiter.limit("60/day")
async def rewrite(req: RewriteRequest, request: Request):
    instr = req.instruction.strip()
    txt   = req.text.strip()

    # Validation
    if not instr:
        raise HTTPException(400, "Instruction is required")
    if not txt:
        raise HTTPException(400, "Text is required")
    if len(txt) > 10_000:
        raise HTTPException(413, "Text too long (max 10,000 chars)")

    # Pre-process
    cleaned = clean_text(txt)

    # Prompt & length match
    prompt = make_prompt(instr, cleaned)
    word_count = len(cleaned.split())
    max_tokens = min(int(word_count * 1.1), 2048)

    # Call Gemini via new SDK
    start = time.time()
    resp = client.models.generate_content(
        model="gemini-2.0-flash-lite",
        contents=prompt,
        max_output_tokens=max_tokens
    )
    rewritten = resp.text()

    # Post-process
    final = clean_text(rewritten)

    # Log
    elapsed = time.time() - start
    logger.info(f"{request.client.host} → {word_count} words rewritten in {elapsed:.2f}s")

    return {"rewrite": final}

# ─── Streaming Rewrite Endpoint ───────────────────────────────────────────────
@app.post("/rewrite/stream")
@limiter.limit("60/day")
async def rewrite_stream(req: RewriteRequest, request: Request):
    instr = req.instruction.strip()
    txt   = req.text.strip()
    if not instr or not txt:
        raise HTTPException(400, "Instruction and text required")

    # Pre-process
    cleaned = clean_text(txt)

    # Prompt & length match
    prompt = make_prompt(instr, cleaned)
    word_count = len(cleaned.split())
    max_tokens = min(int(word_count * 1.1), 2048)

    # build a config object instead of passing kwargs directly
    config = types.GenerateContentConfig(max_output_tokens=max_tokens)
    
    # Streaming call via new SDK
    stream = client.models.generate_content_stream(
        model="gemini-2.0-flash-lite",
        contents=prompt,
        config=config
    )

    def gen():
        for chunk in stream:
            yield clean_text(chunk.text)

    return StreamingResponse(gen(), media_type="text/plain")

# ─── Run with Uvicorn ───────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    debug = os.getenv("FLASK_ENV", "development") == "development"
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.getenv("PORT", 8000)),
        reload=debug
    )
# ─── End of file ────────────────────────────────────────────────────────────────