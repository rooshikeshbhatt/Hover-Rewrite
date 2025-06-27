# backend/main.py
import os
import time
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel

import spacy
from google import genai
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

# ─── spaCy for NER/PROPN protection ──────────────────────────────────────────
nlp = spacy.load("en_core_web_sm")

def get_protected_spans(text: str) -> list[tuple[int,int]]:
    doc = nlp(text)
    spans = []
    for ent in doc.ents:
        if ent.label_ in ("PERSON", "ORG", "GPE"):
            spans.append((ent.start_char, ent.end_char))
    for tok in doc:
        if tok.pos_ == "PROPN":
            spans.append((tok.idx, tok.idx + len(tok.text)))
    return spans

# ─── Grammar/Spell Checker ───────────────────────────────────────────────────
tool = language_tool_python.LanguageTool("en-US")

def clean_text(txt: str) -> str:
    """
    Run LanguageTool on txt, but skip corrections overlapping
    spaCy-protected spans.
    """
    protected = get_protected_spans(txt)
    matches = tool.check(txt)
    for m in sorted(matches, key=lambda m: m.offset, reverse=True):
        # ── SKIP numeric‐formatting rules ─────────────────────────────────
        if m.ruleId in ("COMMA_NUMBER_FORMAT", "DIGIT_GROUPING"):
            continue
        start = m.offset
        end   = m.offset + m.errorLength
        if any(ps <= start < pe or ps < end <= pe for ps, pe in protected):
            continue
        if not m.replacements:
            continue
        repl = m.replacements[0]
        txt = txt[:start] + repl + txt[end:]
    return txt

# ─── Ensure complete sentences ────────────────────────────────────────────────
def finish_complete_sentence(txt: str) -> str:
    """
    If txt doesn’t end in . ? or !, cut back to the last full stop.
    """
    if not txt or txt[-1] in ".?!":
        return txt
    cut = max(txt.rfind("."), txt.rfind("!"), txt.rfind("?"))
    return txt[:cut+1] if cut != -1 else txt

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

# ─── Schemas ─────────────────────────────────────────────────────────────────
class RewriteRequest(BaseModel):
    instruction: str
    text: str

class RewriteResponse(BaseModel):
    rewrite: str

# ─── Helpers ─────────────────────────────────────────────────────────────────
SYSTEM_PROMPT = (
    "You are an expert editor—clear, concise, and engaging.\n"
    "Match the original length (±10%) but never truncate a sentence; always end on a full sentence boundary.\n"
    "Only output the rewritten text; do not add any commentary.\n\n"
)

def make_prompt(instruction: str, text: str) -> str:
    return (
        SYSTEM_PROMPT
        + f"Instruction: {instruction}\n"
        + f"Original Text: {text}\n\n"
        + "Rewritten Text:"
    )

# ─── Synchronous Rewrite Endpoint ────────────────────────────────────────────
@app.post("/rewrite", response_model=RewriteResponse)
@limiter.limit("60/day")
async def rewrite(req: RewriteRequest, request: Request):
    instr = req.instruction.strip()
    txt   = req.text.strip()

    if not instr:
        raise HTTPException(400, "Instruction is required")
    if not txt:
        raise HTTPException(400, "Text is required")
    if len(txt) > 10_000:
        raise HTTPException(413, "Text too long (max 10,000 chars)")

    cleaned = clean_text(txt)
    prompt = make_prompt(instr, cleaned)
    word_count = len(cleaned.split())
    max_tokens = min(int(word_count * 1.1), 2048)

    start = time.time()
    resp = client.models.generate_content(
        model="gemini-2.0-flash-lite",
        contents=prompt,
        max_output_tokens=max_tokens
    )
    rewritten = resp.text()
    final = clean_text(rewritten)
    final = finish_complete_sentence(final)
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

    cleaned = clean_text(txt)
    prompt = make_prompt(instr, cleaned)
    word_count = len(cleaned.split())
    max_tokens = min(int(word_count * 1.1), 2048)

    config = types.GenerateContentConfig(max_output_tokens=max_tokens)
    stream = client.models.generate_content_stream(
        model="gemini-2.0-flash-lite",
        contents=prompt,
        config=config
    )

    async def full_stream():
        out = ""
        for chunk in stream:
            out += chunk.text
        # now run grammar & sentence‐completion once
        cleaned = clean_text(out)
        yield finish_complete_sentence(cleaned)

    return StreamingResponse(full_stream(), media_type="text/plain")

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
