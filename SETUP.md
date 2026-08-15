# Run locally

## Backend terminal

```powershell
cd /path/to/Real-Time-Voice-Translation-System
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
.\venv\Scripts\activate
uvicorn main:app --reload --port 8000
```

## Frontend terminal

```powershell
cd /path/to/Real-Time-Voice-Translation-System/frontend
npm install
npm run dev
```

Open http://localhost:5173. Keep both terminals running.
