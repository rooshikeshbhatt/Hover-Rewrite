from flask import Flask, request, jsonify
from flask_cors import CORS
import google.generativeai as genai
from dotenv import load_dotenv
import os

# Load .env file
load_dotenv()

# Create Flask app
app = Flask(__name__)

# ✅ Enable CORS for all origins (for dev)
CORS(app)

# Configure Gemini model
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
model = genai.GenerativeModel('gemini-2.0-flash-lite')

@app.route("/rewrite", methods=["POST"])
def rewrite():
    data = request.json
    instruction = data.get("instruction", "")
    text = data.get("text", "")
    prompt = f"Instruction: {instruction}\nOriginal Text: {text}\n\nRewritten Text:"
    response = model.generate_content(prompt)
    return jsonify({"rewrite": response.text})

if __name__ == "__main__":
    app.run(debug=True)
