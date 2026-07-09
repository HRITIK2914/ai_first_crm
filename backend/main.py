import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from pydantic import BaseModel

from database import SessionLocal, HCP, Interaction, Material, Sample, Task, init_db
from agent import run_agent_workflow, log_interaction_tool, edit_interaction_tool, schedule_followup_tool, search_hcp_tool

# Use the modern lifespan context manager (replaces deprecated @app.on_event)
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(title="AI-First CRM HCP Module Backend", version="1.0.0", lifespan=lifespan)

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In development, allow all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Dependency to get db session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Pydantic Schemas for validation
class ChatRequest(BaseModel):
    message: str
    history: Optional[List[Dict[str, str]]] = []

class HCPCreate(BaseModel):
    name: str
    specialty: str
    hospital: str
    email: Optional[str] = ""
    phone: Optional[str] = ""

class InteractionCreate(BaseModel):
    hcp_id: int
    interaction_type: str
    date: str
    time: str
    attendees: Optional[str] = ""
    topics_discussed: Optional[str] = ""
    sentiment: Optional[str] = "Neutral"
    materials_shared: Optional[str] = ""
    samples_distributed: Optional[str] = ""
    outcomes: Optional[str] = ""
    follow_up_actions: Optional[str] = ""
    suggested_follow_ups: Optional[str] = ""

class InteractionUpdate(BaseModel):
    interaction_type: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    attendees: Optional[str] = None
    topics_discussed: Optional[str] = None
    sentiment: Optional[str] = None
    materials_shared: Optional[str] = None
    samples_distributed: Optional[str] = None
    outcomes: Optional[str] = None
    follow_up_actions: Optional[str] = None
    suggested_follow_ups: Optional[str] = None

class TaskCreate(BaseModel):
    hcp_id: int
    description: str
    due_date: str

class TaskStatusUpdate(BaseModel):
    status: str  # "Pending" or "Completed"

class SettingsUpdate(BaseModel):
    groq_api_key: str

@app.get("/")
def read_root():
    return {"message": "AI-First CRM Backend is active."}

# ---------------------------------------------------------
# HCP Endpoints
# ---------------------------------------------------------
@app.get("/api/hcps")
def get_hcps(query: Optional[str] = None, db: Session = Depends(get_db)):
    if query:
        return search_hcp_tool(db, query)
    hcps = db.query(HCP).all()
    return hcps

@app.post("/api/hcps")
def create_hcp(data: HCPCreate, db: Session = Depends(get_db)):
    hcp = HCP(
        name=data.name,
        specialty=data.specialty,
        hospital=data.hospital,
        email=data.email,
        phone=data.phone
    )
    db.add(hcp)
    db.commit()
    db.refresh(hcp)
    return hcp

# ---------------------------------------------------------
# Interaction Endpoints
# ---------------------------------------------------------
@app.get("/api/interactions")
def get_interactions(db: Session = Depends(get_db)):
    interactions = db.query(Interaction).order_by(Interaction.created_at.desc()).all()
    res = []
    for i in interactions:
        res.append({
            "id": i.id,
            "hcp_id": i.hcp_id,
            "hcp_name": i.hcp.name if i.hcp else "Unknown",
            "specialty": i.hcp.specialty if i.hcp else "",
            "interaction_type": i.interaction_type,
            "date": i.date,
            "time": i.time,
            "attendees": i.attendees,
            "topics_discussed": i.topics_discussed,
            "sentiment": i.sentiment,
            "materials_shared": i.materials_shared,
            "samples_distributed": i.samples_distributed,
            "outcomes": i.outcomes,
            "follow_up_actions": i.follow_up_actions,
            "suggested_follow_ups": i.suggested_follow_ups
        })
    return res

@app.post("/api/interactions")
def create_interaction(data: InteractionCreate, db: Session = Depends(get_db)):
    res = log_interaction_tool(db, data.dict())
    if res["status"] == "error":
        raise HTTPException(status_code=400, detail=res["message"])
    return res

@app.put("/api/interactions/{id}")
def update_interaction(id: int, updates: InteractionUpdate, db: Session = Depends(get_db)):
    res = edit_interaction_tool(db, id, updates.dict(exclude_none=True))
    if res["status"] == "error":
        raise HTTPException(status_code=404, detail=res["message"])
    return res

@app.delete("/api/interactions/{id}")
def delete_interaction(id: int, db: Session = Depends(get_db)):
    interaction = db.query(Interaction).filter(Interaction.id == id).first()
    if not interaction:
        raise HTTPException(status_code=404, detail=f"Interaction ID {id} not found.")
    db.delete(interaction)
    db.commit()
    return {"status": "success", "message": f"Interaction ID {id} deleted successfully."}

# ---------------------------------------------------------
# Materials & Samples Endpoints
# ---------------------------------------------------------
@app.get("/api/materials")
def get_materials(db: Session = Depends(get_db)):
    return db.query(Material).all()

@app.get("/api/samples")
def get_samples(db: Session = Depends(get_db)):
    return db.query(Sample).all()

# ---------------------------------------------------------
# Tasks Endpoints
# ---------------------------------------------------------
@app.get("/api/tasks")
def get_tasks(db: Session = Depends(get_db)):
    tasks = db.query(Task).all()
    res = []
    for t in tasks:
        res.append({
            "id": t.id,
            "hcp_id": t.hcp_id,
            "hcp_name": t.hcp.name if t.hcp else "Unknown",
            "description": t.description,
            "due_date": t.due_date,
            "status": t.status
        })
    return res

@app.post("/api/tasks")
def create_task(data: TaskCreate, db: Session = Depends(get_db)):
    res = schedule_followup_tool(db, data.hcp_id, data.description, data.due_date)
    if res["status"] == "error":
        raise HTTPException(status_code=400, detail=res["message"])
    return res

@app.patch("/api/tasks/{id}")
def update_task_status(id: int, update: TaskStatusUpdate, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == id).first()
    if not task:
        raise HTTPException(status_code=404, detail=f"Task ID {id} not found.")
    if update.status not in ("Pending", "Completed"):
        raise HTTPException(status_code=400, detail="Status must be 'Pending' or 'Completed'.")
    task.status = update.status
    db.commit()
    db.refresh(task)
    return {
        "status": "success",
        "message": f"Task ID {id} marked as {update.status}.",
        "task": {
            "id": task.id,
            "hcp_id": task.hcp_id,
            "hcp_name": task.hcp.name if task.hcp else "Unknown",
            "description": task.description,
            "due_date": task.due_date,
            "status": task.status
        }
    }

@app.delete("/api/tasks/{id}")
def delete_task(id: int, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == id).first()
    if not task:
        raise HTTPException(status_code=404, detail=f"Task ID {id} not found.")
    db.delete(task)
    db.commit()
    return {"status": "success", "message": f"Task ID {id} deleted successfully."}

# ---------------------------------------------------------
# Conversational Agent Endpoint (LangGraph)
# ---------------------------------------------------------
@app.post("/api/chat")
def chat_agent(payload: ChatRequest):
    try:
        response_data = run_agent_workflow(payload.message, payload.history)
        return response_data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent runtime error: {str(e)}")

# ---------------------------------------------------------
# Settings Configuration Endpoints
# ---------------------------------------------------------
@app.get("/api/settings")
def get_settings():
    return {
        "groq_api_key_set": "GROQ_API_KEY" in os.environ and bool(os.environ["GROQ_API_KEY"]),
        "model": "gemma2-9b-it (fallback to llama-3.3-70b-versatile)"
    }

@app.post("/api/settings")
def update_settings(settings: SettingsUpdate):
    os.environ["GROQ_API_KEY"] = settings.groq_api_key
    # Also write to local backend .env file
    try:
        with open(".env", "w") as f:
            f.write(f"GROQ_API_KEY={settings.groq_api_key}\n")
    except Exception as e:
        print(f"Error writing to env: {e}")
        
    return {"status": "success", "message": "API key updated successfully."}
