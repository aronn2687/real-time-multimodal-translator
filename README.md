# AI Real-Time Translator

An advanced, multi-modal artificial intelligence translation system built to seamlessly translate between text, voice, and documents in real-time. This project leverages state-of-the-art Large Language Models (LLMs) and Natural Language Processing (NLP) techniques for translation, transcription, and evaluation.

This system was designed as a comprehensive AI course assignment to demonstrate practical integrations of modern AI APIs, offline NLP processing, and accurate machine translation evaluation.

## Features

- 💬 **Text Translation**: Instant text translation with robust, offline automatic language detection (`langdetect`).
- 🎙️ **Voice Translation**: Real-time voice-to-text and voice-to-voice translation. Powered by **Groq** (Whisper-large-v3) or **Google Gemini** for lightning-fast transcription.
- 📄 **Document Translation**: Upload `.txt` files to instantly extract and translate bulk text.
- 📊 **Model Evaluation**: An integrated diagnostics panel to calculate mathematically rigorous **BLEU Scores** using `nltk` by comparing the AI's translation against your Ground Truth reference sentences.
- ⚙️ **User Profiles**: Persistent user profiles utilizing SQLite. Users can customize their default language, UI theme (Dark/Light), and their preferred AI Provider (Gemini vs Groq).

## Technology Stack

- **Backend:** Python, FastAPI, SQLite
- **Frontend:** Vanilla JavaScript, HTML5, CSS3, Vite
- **AI / NLP Libraries:** `google-generativeai`, `groq`, `deep-translator`, `gTTS`, `langdetect`, `nltk`
- **Document Processing:** `pypdf`, `python-docx`, `reportlab`

---

## Setup & Installation

### Prerequisites
- Python 3.8+
- Node.js & npm
- FFmpeg (Required for Whisper/Groq Voice AI)

### 1. Environment Variables
Create a `.env` file in the root directory and add your API keys:
```env
GOOGLE_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
```

### 2. Backend Setup (Python)
From the project root, create and activate a virtual environment:
```powershell
python -m venv venv
.\venv\Scripts\activate
```
Install the maintained dependency list:
```powershell
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 3. Frontend Setup (Node)
Navigate to the frontend directory and install the packages:
```powershell
Set-Location .\frontend
npm install
```

---

## Running the Application

You will need to run the frontend and backend servers simultaneously in two separate terminals.

**Terminal 1: Backend Server**
```powershell
# Ensure you are in the project root directory
.\venv\Scripts\activate
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2: Frontend Server**
```powershell
# Ensure you are in the project root directory, then navigate to frontend
cd frontend
npm run dev -- --host 127.0.0.1
```

Open `http://localhost:5173` in your browser. Keep both terminals running. The backend API is at `http://127.0.0.1:8000` and interactive docs are at `http://127.0.0.1:8000/docs`.

For voice translation, install FFmpeg and configure `GOOGLE_API_KEY` or `GROQ_API_KEY` in `.env`.
