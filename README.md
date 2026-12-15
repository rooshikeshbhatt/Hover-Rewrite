# Hover-Rewrite

**Hover-Rewrite** is a blazing-fast, context-aware AI rewriting engine for your browser. Just hover over any text input, choose or type an instruction, and watch your words transform in place—powered by Google Gemini 2.0 Flash Lite.

---

## 🚀 Features

- ⚡ **Real-time streaming rewrites** via a FastAPI backend  
- 🎯 **Free-form instructions & tone selection** (formal, casual, concise, etc.)  
- 🖱️ **Minimal hover-activated UI** for any `<textarea>` or `contenteditable` field  
- 🔄 **In-place replacement** with undo support  
- 🛠️ **Web preview interface** (`Frontend/index.html`) for prompt iteration  
- 🔒 **Built-in rate-limiting & CORS** for local-dev security  

---

## 🔍 Demo

1. **Web Preview**  
   - Open `Frontend/index.html` in your browser  
   - Paste text → type an instruction → click **Rewrite**  
   - See a type-writer animation of your rewritten text

2. **Chrome Extension**  
   - Load the `Extension/` folder in Chrome’s **Developer Mode → Load unpacked**  
   - Hover over any input, click the floating ✨ **Rewrite** button  
   - Preview or replace your text without leaving the page  

---

## ⚙️ Installation & Setup

### Prerequisites

- Python 3.10+  
- [Google Gemini API key](https://developers.generativeai.google/)  
- (Optional) Node.js & npm if you plan to bundle or publish the extension  

### Backend

1. **Clone & enter the backend folder**  
   ```bash
   git clone https://github.com/rooshikeshbhatt/Hover-Rewrite.git
   cd Hover-Rewrite/Backend
   ```

2. **Create a `.env` file** based on `.env.example`:  
   ```dotenv
   GEMINI_API_KEY=your_api_key_here
   APP_ENV=development
   PORT=8000
   # In production, set ALLOWED_ORIGINS to a comma-separated list of your domains
   ALLOWED_ORIGINS=
   ```

3. **Install dependencies & run**  
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   uvicorn app:app --reload
   ```

4. **Health check** → `GET http://localhost:8000/ping`

5. **Rewrite streaming endpoint** → `POST http://localhost:8000/rewrite/stream`  
   - JSON body:  
     ```json
     { "instruction": "Make it more formal", "text": "Your original text…" }
     ```

### Frontend Preview

- Simply open `Frontend/index.html` in Chrome/Firefox and hit **Rewrite**.

### Chrome Extension

1. Open `chrome://extensions` in Chrome  
2. Enable **Developer mode**  
3. Click **Load unpacked** → select the `Extension/` directory  
4. Hover over any text field to see the Rewrite button

**Note:** The extension is configured to work with a local backend at `http://localhost:8000`. If you deploy the backend, you'll need to update the URL in `Extension/content.js`.  

---

## 🗂️ Project Structure

```
Hover-Rewrite/
├── Backend/
│   ├── app.py               # FastAPI backend with /ping & /rewrite/stream
│   ├── requirements.txt     # Python deps (fastapi, google-genai, slowapi, etc.)
│   └── .env.example         # Example environment variables
├── Frontend/
│   └── index.html           # Static HTML preview + type-writer demo
├── Extension/
│   ├── manifest.json        # Chrome extension manifest
│   ├── content.js           # Injects Rewrite button into pages
│   ├── popup.html           # Small popup UI
│   ├── popup.js             # Fetches backend & renders output
│   └── style.css            # Minimal styling
└── Documentation/
    └── Phase1-MVP-ROADMAP.docx
```

---

## 📈 Roadmap

- **Phase 1 – MVP (✔️)**  
  Backend streaming API, web preview, Chrome extension core, in-place replacement, error handling & basic UI polish.  
- **Phase 2 – Fine-Tuning**  
  QLoRA + DPO on an open-source model for deeper personalization.  
- **Phase 3 – Local Testing**  
  Swap out Gemini API for your fine-tuned local model; end-to-end QA.  
- **Phase 4 – Cloud Scaling**  
  Deploy on vLLM with A10G Spot instances (RunPod) for high-throughput inference.

---

## 🤝 Contributing

1. Fork the repo  
2. Create a feature branch (`git checkout -b feature/your-idea`)  
3. Commit your changes & push  
4. Open a Pull Request—PRs are welcome for bug fixes, features, and docs!

---

## 📄 License

This project is released under the **MIT License**. See [LICENSE](LICENSE) for details.
