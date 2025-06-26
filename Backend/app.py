# backend/main.py
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import google.generativeai as genai
from dotenv import load_dotenv

# ─── Load environment ────────────────────────────────────────────────────────
load_dotenv()
API_KEY = os.getenv("GEMINI_API_KEY")
if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY not set in .env")

# ─── Configure Gemini model ─────────────────────────────────────────────────
genai.configure(api_key=API_KEY) # type: ignore
model = genai.GenerativeModel("gemini-2.0-flash-lite") # type: ignore

# ─── FastAPI app setup ──────────────────────────────────────────────────────
app = FastAPI(
    title="Hover-Rewrite API",
    description="Rewrite text via Gemini 2.0 Flash-Lite",
    version="1.0.0",
)

# ─── CORS (Dev) ──────────────────────────────────────────────────────────────
# In production, replace ["*"] with a whitelist like ["https://mydomain.com"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST"],
    allow_headers=["*"],
)

# ─── Request / Response Schemas ─────────────────────────────────────────────
class RewriteRequest(BaseModel):
    instruction: str
    text: str

class RewriteResponse(BaseModel):
    rewrite: str

# ─── Endpoint ────────────────────────────────────────────────────────────────
@app.post("/rewrite", response_model=RewriteResponse)
async def rewrite(req: RewriteRequest):
    instr = req.instruction.strip()
    txt   = req.text.strip()

    # ─ Validation ────────────────────────────────────────────────────────────
    if not instr:
        raise HTTPException(400, "Instruction is required")
    if not txt:
        raise HTTPException(400, "Text is required")
    if len(txt) > 10_000:
        raise HTTPException(413, "Text too long (max 10,000 chars)")

    # ─ Prompt engineering ─────────────────────────────────────────────────────
    prompt = (
        "You are a smart, witty assistant that rewrites text based on creative instructions.\n"
        f"Instruction: {instr}\n"
        f"Original Text: {txt}\n\n"
        "Rewritten Text:"
    )

    # ─ Call Gemini & return ──────────────────────────────────────────────────
    resp = model.generate_content(prompt)
    return {"rewrite": resp.text}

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
