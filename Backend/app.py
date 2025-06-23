from flask import Flask, request, jsonify
import google.generativeai as genai
from dotenv import load_dotenv
import os
from flask_cors import CORS

app = Flask(__name__)
CORS(app)  # 👈 Add this line to enable all origins

# Load .env file
load_dotenv()

# Configure Gemini model
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
model = genai.GenerativeModel('gemini-2.0-flash-lite')

# Initialize Flask app
app = Flask(__name__)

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
# This code sets up a Flask web application that uses the Gemini API to rewrite text based on a given instruction.
# The application listens for POST requests at the "/rewrite" endpoint, where it expects a JSON payload containing an "instruction" and "text".