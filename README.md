# AI-First CRM HCP Module - Log Interaction Screen

This repository contains the complete frontend and backend code for the **AI-First CRM Healthcare Professional (HCP) Module**. It features a modern, premium **Log Interaction Screen** which allows sales representatives to log meetings, calls, and email interactions either via a highly structured form or through an intelligent conversational chat interface.

The application leverages a **LangGraph** state machine workflow to perform entity extraction, sentiment detection, automated material recommendation, and task scheduling.

---

## Technical Stack & Features

- **Frontend**: React (Vite, Javascript) + Redux (Redux Toolkit) + TailwindCSS (v4)
- **Backend**: Python FastAPI + SQLAlchemy + SQLite
- **AI Orchestration**: LangGraph State Machine Graph
- **AI Models**: Groq Cloud (`gemma2-9b-it` or `llama-3.3-70b-versatile` context models).
- **Graceful Fallback**: If no Groq API Key is supplied, the system operates in a custom high-fidelity **Mock NLP Mode** that matches LLM outputs, ensuring the app is immediately testable and functional out of the box!

---

## Directory Structure

```
ai_first_crm/
├── backend/
│   ├── database.py       # DB schema and initial data seeding
│   ├── agent.py          # LangGraph state workflow and 5 Sales Tools
│   ├── main.py           # FastAPI server and routing
│   ├── test_agent.py     # Backend test suite
│   └── requirements.txt  # Python requirements
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.jsx                # Settings and status bar
│   │   │   ├── LogInteractionForm.jsx    # Left structured form
│   │   │   ├── ChatInterface.jsx         # Right conversational chat
│   │   │   └── InteractionHistory.jsx    # Logged interactions feed
│   │   ├── store/
│   │   │   └── index.js                  # Redux Toolkit global state store
│   │   ├── App.jsx                       # App assembly and initial data loaders
│   │   ├── main.jsx                      # Redux Provider wrap
│   │   └── index.css                     # Tailwind CSS & Typography
│   └── package.json
└── README.md             # This document
```

---

## 5 Specialized Sales Tools Implemented

The LangGraph Agent uses the following 5 custom tools:
1. **Search HCPs (`search_hcp_tool`)**: Queries HCP profiles from the database to match names or specialties.
2. **Recommend Materials (`recommend_materials_tool`)**: Matches discussed topics with seeded brochures or clinical trials (e.g. recommending *Oncoboost Phase III PDF* for Oncology topics).
3. **Log Interaction (`log_interaction_tool`)**: Extracts entities from rep notes, parses data structures, and commits records to the database while dynamically adjusting sample inventory.
4. **Edit Interaction (`edit_interaction_tool`)**: Allows modifying previously logged interactions.
5. **Schedule Follow-up (`schedule_followup_tool`)**: Automatically creates calendar tasks based on agreed outcomes.

---

## Setup & Running Instructions

### 1. Run Backend (FastAPI)

1. Navigate to the `backend` folder:
   ```bash
   cd backend
   ```
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the backend server using uvicorn:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
   *The backend runs on `http://localhost:8000`. The SQLite DB `crm.db` is auto-created and populated with seed data on first run.*

### 2. Run Frontend (React)

1. Open a new terminal and navigate to the `frontend` folder:
   ```bash
   cd frontend
   ```
2. Install node packages:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The frontend runs on `http://localhost:5173`.*

---

## Verifying Backend Tests

To run the automated test suite testing the LangGraph agent state machine, NLP heuristics, and FastAPI routers:
```bash
cd backend
python -m unittest test_agent.py
```
