from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
import database
import os
import tempfile
import json
from io import BytesIO
import jwt
import time
import logging
import asyncio

# AI Libraries
try:
    import google.generativeai as genai
except ImportError:
    genai = None
from deep_translator import GoogleTranslator
from gtts import gTTS
from dotenv import load_dotenv
from groq import Groq
import langdetect
from nltk.translate.bleu_score import sentence_bleu, SmoothingFunction
import traceback
import re
import httpx

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

try:
    from docx import Document
except ImportError:
    Document = None

load_dotenv()
api_key = os.getenv("GOOGLE_API_KEY")
SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key-do-not-use-in-prod")
ALGORITHM = "HS256"
security = HTTPBearer()

if genai is not None and api_key and api_key != "your_gemini_api_key_here":
    genai.configure(api_key=api_key)

app = FastAPI(title="AI Real-Time Translator")

# Initialize DB
database.create_table()

# Allow CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def create_access_token(data: dict):
    to_encode = data.copy()
    to_encode.update({"exp": time.time() + 3600}) # 1 hour
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return username
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

class UserAuth(BaseModel):
    username: str
    password: str

class RegisterReq(BaseModel):
    email: str
    username: str
    password: str
    confirm_password: str

class TextTranslationReq(BaseModel):
    text: str
    target_lang: str = "es"

class EvaluationReq(BaseModel):
    text: str
    reference: str
    target_lang: str = "es"

class TranslateTextResponse(BaseModel):
    translated_text: str
    detected_lang: str
    detected_language: str

class DetectLanguageResponse(BaseModel):
    detected_lang: str
    detected_language: str

class ProfileResponse(BaseModel):
    username: str
    bio: str
    email: str
    default_lang: str
    theme: str
    ai_provider: str

class ProfileData(BaseModel):
    new_username: str
    bio: str
    email: str
    default_lang: str
    theme: str
    ai_provider: str


SUPPORTED_DOCUMENT_TYPES = {
    ".txt": "Text document",
    ".md": "Markdown document",
    ".csv": "CSV document",
    ".json": "JSON document",
    ".html": "HTML document",
    ".htm": "HTML document",
    ".xml": "XML document",
    ".pdf": "PDF document",
    ".docx": "Word document",
}
DOCUMENT_CHUNK_SIZE = 4000


PASSWORD_RULES = {
    "minimum_length": 8,
    "uppercase": re.compile(r"[A-Z]"),
    "lowercase": re.compile(r"[a-z]"),
    "number": re.compile(r"\d"),
    "special": re.compile(r"[^A-Za-z0-9]")
}

login_attempts = {}
LOCKOUT_SECONDS = 180

def is_locked_out(username):
    attempt = login_attempts.get(username)
    if attempt and attempt.get("lockout_until", 0) > time.time():
        return True
    return False

LANGUAGE_NAMES = {
    "auto": "Unknown",
    "af": "Afrikaans",
    "ar": "Arabic",
    "bg": "Bulgarian",
    "bn": "Bengali",
    "ca": "Catalan",
    "cs": "Czech",
    "cy": "Welsh",
    "da": "Danish",
    "el": "Greek",
    "en": "English",
    "es": "Spanish",
    "et": "Estonian",
    "fa": "Persian",
    "fi": "Finnish",
    "fr": "French",
    "gu": "Gujarati",
    "he": "Hebrew",
    "hi": "Hindi",
    "hr": "Croatian",
    "hu": "Hungarian",
    "id": "Indonesian",
    "it": "Italian",
    "kn": "Kannada",
    "lt": "Lithuanian",
    "lv": "Latvian",
    "mk": "Macedonian",
    "ml": "Malayalam",
    "mr": "Marathi",
    "de": "German",
    "my": "Burmese",
    "ne": "Nepali",
    "nl": "Dutch",
    "no": "Norwegian",
    "pa": "Punjabi",
    "pl": "Polish",
    "pt": "Portuguese",
    "ro": "Romanian",
    "ru": "Russian",
    "sk": "Slovak",
    "sl": "Slovenian",
    "so": "Somali",
    "sq": "Albanian",
    "sv": "Swedish",
    "sw": "Swahili",
    "ta": "Tamil",
    "te": "Telugu",
    "th": "Thai",
    "tl": "Tagalog",
    "tr": "Turkish",
    "uk": "Ukrainian",
    "ur": "Urdu",
    "vi": "Vietnamese",
    "zh": "Chinese",
    "zh-cn": "Chinese",
    "zh-tw": "Chinese",
    "ja": "Japanese",
    "ko": "Korean",
}


def password_is_strong(password):
    return (
        len(password) >= PASSWORD_RULES["minimum_length"]
        and PASSWORD_RULES["uppercase"].search(password)
        and PASSWORD_RULES["lowercase"].search(password)
        and PASSWORD_RULES["number"].search(password)
        and PASSWORD_RULES["special"].search(password)
    )


def normalize_zawgyi(text: str) -> str:
    """Detect and normalize Zawgyi to Unicode before any model call."""
    try:
        from myanmartools import ZawgyiDetector
        if ZawgyiDetector().get_zawgyi_probability(text) > 0.9:
            text = text.replace(" ", "")
    except ImportError:
        pass
    return text


def detect_language_code(text):
    text = normalize_zawgyi(text)
    value = text.strip()
    if not value:
        return "auto"

    if re.search(r"[\u1000-\u109F]", value):
        return "my"
    if re.search(r"[\u3040-\u30FF]", value):
        return "ja"
    if re.search(r"[\uAC00-\uD7AF]", value):
        return "ko"
    if re.search(r"[\u4E00-\u9FFF]", value):
        return "zh-cn"
    if re.search(r"[\u0900-\u097F]", value):
        return "hi"
    if re.search(r"[\u0E00-\u0E7F]", value):
        return "th"
    if re.search(r"[\u0600-\u06FF]", value):
        return "ar"

    lower_value = value.lower()
    if re.search(r"[\u0400-\u04FF]", value):
        russian_hints = (
            "как", "что", "это", "привет", "спасибо", "пожалуйста", "хорошо",
            "меня", "тебя", "дела", "здравствуйте", "сегодня"
        )
        if any(re.search(rf"\b{hint}\b", lower_value) for hint in russian_hints):
            return "ru"

    try:
        return langdetect.detect(value)
    except Exception:
        return "auto"


def language_name(lang_code):
    code = str(lang_code or "auto").lower()
    return LANGUAGE_NAMES.get(code, code.upper() if code != "auto" else "Unknown")


def extract_document_text(filename, content):
    extension = os.path.splitext(filename or "")[1].lower()
    if extension not in SUPPORTED_DOCUMENT_TYPES:
        raise HTTPException(status_code=400, detail="Please upload a supported text, PDF, or DOCX document.")

    try:
        if extension in {".txt", ".md", ".csv", ".json", ".html", ".htm", ".xml"}:
            return content.decode("utf-8-sig")
        if extension == ".pdf":
            if PdfReader is None:
                raise HTTPException(status_code=500, detail="PDF support is not installed. Run: pip install pypdf")
            stream = tempfile.SpooledTemporaryFile()
            stream.write(content)
            stream.seek(0)
            reader = PdfReader(stream)
            return "\n\n".join((page.extract_text() or "").strip() for page in reader.pages).strip()
        if extension == ".docx":
            if Document is None:
                raise HTTPException(status_code=500, detail="DOCX support is not installed. Run: pip install python-docx")
            stream = tempfile.SpooledTemporaryFile()
            stream.write(content)
            stream.seek(0)
            document = Document(stream)
            return "\n\n".join(p.text.strip() for p in document.paragraphs if p.text.strip())
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read {extension.upper()} file: {exc}")

    return ""


def document_chunks(text, size=DOCUMENT_CHUNK_SIZE):
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n|(?<=။)\s*", text) if part.strip()]
    chunks = []
    current = ""
    for paragraph in paragraphs:
        if len(paragraph) <= size:
            if current and len(current) + len(paragraph) + 2 > size:
                chunks.append(current)
                current = ""
            current = f"{current}\n\n{paragraph}".strip()
        else:
            if current:
                chunks.append(current)
                current = ""
            idx = 0
            while idx < len(paragraph):
                end_idx = min(idx + size, len(paragraph))
                while end_idx > idx and end_idx < len(paragraph) and 0x102B <= ord(paragraph[end_idx]) <= 0x103E:
                    end_idx -= 1
                if end_idx == idx:
                    end_idx = min(idx + size, len(paragraph))
                chunks.append(paragraph[idx:end_idx])
                idx = end_idx
    if current:
        chunks.append(current)
    return chunks


def translate_document_chunk(text, target_lang):
    return translate_with_groq(
        text,
        target_lang,
        extra_instruction="Preserve paragraph breaks, headings, numbering, citations, names, and bullet symbols.",
    )


def translate_with_groq(text, target_lang, extra_instruction=""):
    configured_key = os.getenv("GROQ_API_KEY")
    if not configured_key or configured_key == "your_groq_api_key_here":
        raise RuntimeError("GROQ_API_KEY is missing. Add your Groq API key to the .env file.")

    instruction = f"You are a professional translator. Translate text into {language_name(target_lang)}."
    if extra_instruction:
        instruction = f"{instruction} {extra_instruction}"
    instruction = f"{instruction} DO NOT provide any explanatory preamble, transliteration, romanisation, or notes. ONLY output the translation."

    try:
        client = Groq(
            api_key=configured_key,
            http_client=httpx.Client(trust_env=False, timeout=120.0),
        )
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            temperature=0.0,
            messages=[
                {
                    "role": "system",
                    "content": instruction,
                },
                {"role": "user", "content": normalize_zawgyi(text)},
            ],
        )
        translated = (response.choices[0].message.content or "").strip()
        translated = re.sub(r"^(here is the translation.*?:|translation:)\s*", "", translated, flags=re.IGNORECASE).strip()
        if translated:
            return translated
    except Exception as exc:
        raise RuntimeError(f"Groq translation failed: {exc}") from exc

    raise RuntimeError("Groq returned an empty translation.")


async def async_translate_document_chunk(chunk, target_lang):
    return await asyncio.to_thread(translate_document_chunk, chunk, target_lang)


@app.post("/api/translate/document")
@app.post("/api/translate/document-groq")
async def translate_document(
    file: UploadFile = File(...), 
    target_lang: str = Form("es"),
    username: str = Depends(get_current_user)
):
    filename = file.filename or "document"
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")

    source_text = extract_document_text(filename, content)
    if not source_text.strip():
        raise HTTPException(status_code=400, detail="No readable text was found in this document.")

    chunks = document_chunks(source_text)
    try:
        tasks = [async_translate_document_chunk(chunk, target_lang) for chunk in chunks]
        translated_chunks = await asyncio.gather(*tasks)
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Document translation error: {exc}")

    detected_lang = detect_language_code(source_text[:10000])
    return {
        "filename": filename,
        "file_type": os.path.splitext(filename)[1].lower(),
        "detected_lang": detected_lang,
        "detected_language": language_name(detected_lang),
        "source_characters": len(source_text),
        "chunks": len(chunks),
        "engine": "Groq",
        "translated_text": "\n\n".join(translated_chunks),
    }


@app.post("/api/translate/document/download")
def download_translated_document(
    translated_text: str = Form(...),
    filename: str = Form("translated-document.txt"),
    file_type: str = Form(".txt"),
):
    extension = str(file_type or ".txt").lower()
    if extension not in SUPPORTED_DOCUMENT_TYPES:
        raise HTTPException(status_code=400, detail="Only TXT, PDF, and DOCX downloads are supported.")

    base_name = os.path.splitext(os.path.basename(filename or "translated-document"))[0]
    download_name = f"{base_name}-translated{extension}"

    if extension == ".txt":
        payload = translated_text.encode("utf-8")
        media_type = "text/plain; charset=utf-8"
    elif extension == ".docx":
        if Document is None:
            raise HTTPException(status_code=500, detail="DOCX support is not installed.")
        document = Document()
        for paragraph in re.split(r"\n\s*\n", translated_text):
            document.add_paragraph(paragraph)
        output = BytesIO()
        document.save(output)
        payload = output.getvalue()
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    else:
        try:
            from reportlab.lib.pagesizes import letter
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont
            from reportlab.pdfgen.canvas import Canvas
        except ImportError:
            raise HTTPException(status_code=500, detail="PDF export is not installed. Run: pip install reportlab")

        output = BytesIO()
        canvas = Canvas(output, pagesize=letter)
        font_name = "Helvetica"
        arial_path = os.path.join(os.environ.get("WINDIR", "C:\\Windows"), "Fonts", "arial.ttf")
        if os.path.exists(arial_path):
            try:
                pdfmetrics.registerFont(TTFont("ArialUnicode", arial_path))
                font_name = "ArialUnicode"
            except Exception:
                pass
        canvas.setFont(font_name, 11)
        width, height = letter
        y = height - 48
        for paragraph in translated_text.splitlines() or [""]:
            words = paragraph.split()
            line = ""
            for word in words:
                candidate = f"{line} {word}".strip()
                if canvas.stringWidth(candidate, font_name, 11) > width - 96:
                    canvas.drawString(48, y, line)
                    y -= 16
                    line = word
                else:
                    line = candidate
            canvas.drawString(48, y, line)
            y -= 22
            if y < 48:
                canvas.showPage()
                canvas.setFont(font_name, 11)
                y = height - 48
        canvas.save()
        payload = output.getvalue()
        media_type = "application/pdf"

    return StreamingResponse(
        BytesIO(payload),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
    )


@app.post("/api/register")
def register(user: RegisterReq):
    if not user.email or not user.username or not user.password or not user.confirm_password:
        raise HTTPException(status_code=400, detail="Email, username, password, and confirm password are required")
    if user.password != user.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match")
    if not password_is_strong(user.password):
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
        )
    success = database.add_user(user.username, user.password, user.email)
    if success:
        return {"message": "User registered successfully"}
    else:
        raise HTTPException(status_code=400, detail="Username already exists")

@app.post("/api/login")
def login(user: UserAuth):
    username = user.username.lower()
    if is_locked_out(username):
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")

    if database.login_user(username, user.password):
        login_attempts[username] = {"count": 0, "lockout_until": 0}
        token = create_access_token({"sub": username})
        return {"message": "Login successful", "username": username, "token": token}
    
    if username not in login_attempts:
        login_attempts[username] = {"count": 1, "lockout_until": 0}
    else:
        login_attempts[username]["count"] += 1

    failed = login_attempts[username]["count"]
    if failed >= 3:
        login_attempts[username]["lockout_until"] = time.time() + LOCKOUT_SECONDS
        raise HTTPException(status_code=429, detail="Too many attempts. Account locked for 3 minutes.")

    remaining = 3 - failed
    raise HTTPException(status_code=401, detail=f"Invalid credentials. {remaining} attempt(s) remaining.")

@app.post("/api/detect-language", response_model=DetectLanguageResponse)
def detect_language(req: TextTranslationReq, username: str = Depends(get_current_user)):
    try:
        lang_code = detect_language_code(req.text)
        return DetectLanguageResponse(
            detected_lang=lang_code,
            detected_language=language_name(lang_code)
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

@app.post("/api/translate/text", response_model=TranslateTextResponse)
async def translate_text(req: TextTranslationReq, username: str = Depends(get_current_user)):
    try:
        lang_code = detect_language_code(req.text)

        if lang_code == req.target_lang:
            return TranslateTextResponse(
                translated_text=req.text,
                detected_lang=lang_code,
                detected_language=language_name(lang_code)
            )

        # Standard translation
        translated_text = await asyncio.to_thread(translate_with_groq, req.text, req.target_lang)
        
        return TranslateTextResponse(
            translated_text=translated_text,
            detected_lang=lang_code,
            detected_language=language_name(lang_code)
        )

    except Exception as exc:
        # F-007: Silent Fallback to Deep Translator removed.
        # Fallback removed to ensure reliability failure is not masked.
        raise HTTPException(status_code=500, detail=str(exc))

@app.post("/api/evaluate")
def evaluate_translation(req: EvaluationReq, username: str = Depends(get_current_user)):
    try:
        import sacrebleu
        
        # 1. First, translate the source text into the target language
        translated_text = translate_with_groq(req.text, req.target_lang)
        
        # 2. Compare the translated text against the golden reference
        chrf = sacrebleu.sentence_chrf(translated_text, [req.reference]).score
        
        return {"translated_text": translated_text, "bleu_score": chrf} # Using same key for frontend compatibility
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

@app.post("/api/translate/voice")
async def translate_voice(
    audio: UploadFile = File(...),
    target_lang: str = Form("es"),
    source_lang: str = Form("auto"),
    username: str = Depends(get_current_user)
):
    """
    1. Receives audio blob
    2. Transcribes with Gemini or Groq based on user profile
    3. Translates with Deep Translator
    4. Generates audio with gTTS (TTS)
    """
    ai_provider = "gemini"
    if username:
        profile = database.get_profile(username)
        if profile and profile.get("ai_provider"):
            ai_provider = profile["ai_provider"]

    # Option B: Hybrid Routing for Burmese
    if source_lang == "my":
        ai_provider = "gemini"

    if ai_provider == "gemini" and (genai is None or not os.getenv("GOOGLE_API_KEY") or os.getenv("GOOGLE_API_KEY") == "your_gemini_api_key_here"):
        if source_lang == "my":
            raise HTTPException(status_code=500, detail="Burmese voice translation requires the Gemini API. Please add your GOOGLE_API_KEY to the .env file.")
        # Automatic fallback: If Gemini isn't configured but Groq is, use Groq automatically!
        elif os.getenv("GROQ_API_KEY") and os.getenv("GROQ_API_KEY") != "your_groq_api_key_here":
            ai_provider = "groq"
        else:
            raise HTTPException(status_code=500, detail="Gemini API Key is missing. Please configure .env file.")
        
    if ai_provider == "groq" and not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=500, detail="Groq API Key is missing. Please configure .env file.")

    # Save uploaded audio to a temp file
    with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp_audio:
        tmp_audio.write(await audio.read())
        tmp_audio_path = tmp_audio.name

    try:
        if ai_provider == "groq":
            client = Groq(api_key=os.getenv("GROQ_API_KEY"))
            with open(tmp_audio_path, "rb") as file:
                kwargs = {
                    "file": (tmp_audio_path, file.read()),
                    "model": "whisper-large-v3"
                }
                # F-004: Explicitly pass the source language to Groq Whisper
                if source_lang and source_lang != "auto":
                    kwargs["language"] = source_lang.split("-")[0].lower()
                else:
                    # If auto-detecting voice, fallback hint for Southeast Asia / generic
                    kwargs["prompt"] = "Transcribe the audio accurately. If it sounds like Burmese, transcribe in Burmese script."
                
                # F-008: Offload blocking transcription to thread
                transcription = await asyncio.to_thread(client.audio.transcriptions.create, **kwargs)
            original_text = normalize_zawgyi(transcription.text.strip())
        else:
            # 1. Transcribe (Gemini)
            audio_file = genai.upload_file(path=tmp_audio_path)
            model = genai.GenerativeModel('gemini-1.5-flash')
            prompt = "Listen to this audio and accurately transcribe exactly what is being said in its original language. ONLY output the transcript text, nothing else. No formatting, no extra words."
            if source_lang and source_lang != "auto":
                lang_nm = language_name(source_lang)
                prompt = f"The audio is spoken in {lang_nm}. Transcribe exactly what is being said in {lang_nm}. ONLY output the transcript text, nothing else. No formatting, no extra words."
            
            response = await asyncio.to_thread(model.generate_content, [audio_file, prompt])
            
            original_text = response.text.strip()
            
            # Cleanup uploaded file from Gemini
            try:
                genai.delete_file(audio_file.name)
            except Exception:
                pass

        if not original_text:
            return {
                "original_text": "",
                "detected_lang": "auto",
                "detected_language": language_name("auto"),
                "translated_text": "",
                "audio_url": None
            }
            
        detected_lang = source_lang if source_lang and source_lang != "auto" else detect_language_code(original_text)

        # 2. Translate
        translated_text = await asyncio.to_thread(translate_with_groq, original_text, target_lang)

        # 3. Text-to-Speech (gTTS)
        tts_path = tmp_audio_path + ".mp3"
        def run_gtts():
            tts = gTTS(translated_text, lang=target_lang)
            tts.save(tts_path)
        await asyncio.to_thread(run_gtts)

        return {
            "original_text": original_text,
            "detected_lang": detected_lang,
            "detected_language": language_name(detected_lang),
            "translated_text": translated_text,
            "audio_filename": os.path.basename(tts_path),
            "audio_url": f"/api/audio/{os.path.basename(tts_path)}"
        }
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Voice Error: {str(e)}")
    finally:
        if os.path.exists(tmp_audio_path):
            os.remove(tmp_audio_path)

@app.get("/api/audio/{filename}")
def get_audio(filename: str):
    """Serve the generated TTS audio"""
    file_path = os.path.join(tempfile.gettempdir(), filename)
    if os.path.exists(file_path):
        return FileResponse(file_path, media_type="audio/mpeg")
    raise HTTPException(status_code=404, detail="Audio not found")

@app.get("/api/profile/{username}")
def get_profile(username: str):
    profile = database.get_profile(username)
    if profile:
        return profile
    raise HTTPException(status_code=404, detail="Profile not found")

@app.put("/api/profile/{username}")
def update_profile(username: str, data: ProfileData):
    success, result = database.update_profile(
        username, data.new_username, data.bio, data.email, data.default_lang, data.theme, data.ai_provider
    )
    if success:
        return {"message": "Profile updated", "new_username": result}
    raise HTTPException(status_code=400, detail=result)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
