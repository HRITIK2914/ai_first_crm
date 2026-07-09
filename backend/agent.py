import os
import re
import json
from datetime import datetime
from typing import TypedDict, List, Dict, Any, Optional
from pydantic import BaseModel, Field

from sqlalchemy.orm import Session
from database import SessionLocal, HCP, Interaction, Material, Sample, Task, init_db

# Define LangGraph State
class AgentState(TypedDict):
    messages: List[Dict[str, str]]
    form_state: Dict[str, Any]
    hcp_id: Optional[int]
    extracted_info: Dict[str, Any]
    tools_called: List[str]
    next_step: str
    reply: str

# ---------------------------------------------------------
# Sales Tools Definition
# ---------------------------------------------------------

def search_hcp_tool(db: Session, query: str) -> List[Dict[str, Any]]:
    """Tool to search for HCPs by name or specialty in the database."""
    hcps = db.query(HCP).filter(
        (HCP.name.like(f"%{query}%")) | 
        (HCP.specialty.like(f"%{query}%")) |
        (HCP.hospital.like(f"%{query}%"))
    ).all()
    
    return [
        {
            "id": h.id,
            "name": h.name,
            "specialty": h.specialty,
            "hospital": h.hospital,
            "email": h.email,
            "phone": h.phone
        } for h in hcps
    ]

def log_interaction_tool(db: Session, data: Dict[str, Any]) -> Dict[str, Any]:
    """Tool to log a new interaction with an HCP."""
    hcp_id = data.get("hcp_id")
    if not hcp_id and data.get("hcp_name"):
        # Try to find HCP by name
        hcp = db.query(HCP).filter(HCP.name.like(f"%{data['hcp_name']}%")).first()
        if hcp:
            hcp_id = hcp.id
            
    if not hcp_id:
        return {"status": "error", "message": "HCP not found in database. Please add or select a valid HCP."}
        
    # Create interaction
    interaction = Interaction(
        hcp_id=hcp_id,
        interaction_type=data.get("interaction_type", "Meeting"),
        date=data.get("date", datetime.today().strftime("%Y-%m-%d")),
        time=data.get("time", datetime.now().strftime("%H:%M")),
        attendees=data.get("attendees", ""),
        topics_discussed=data.get("topics_discussed", ""),
        sentiment=data.get("sentiment", "Neutral"),
        materials_shared=data.get("materials_shared", ""),
        samples_distributed=data.get("samples_distributed", ""),
        outcomes=data.get("outcomes", ""),
        follow_up_actions=data.get("follow_up_actions", ""),
        suggested_follow_ups=data.get("suggested_follow_ups", "")
    )
    db.add(interaction)
    db.commit()
    db.refresh(interaction)
    
    # Update inventory for samples distributed
    samples_str = data.get("samples_distributed", "")
    if samples_str:
        # Expected format: "Sample Name: Qty, Another Sample: Qty"
        parts = [p.strip() for p in samples_str.split(",") if p.strip()]
        for part in parts:
            if ":" in part:
                name, qty_str = part.split(":", 1)
                try:
                    qty = int(qty_str.strip())
                    sample = db.query(Sample).filter(Sample.name.like(f"%{name.strip()}%")).first()
                    if sample:
                        sample.inventory = max(0, sample.inventory - qty)
                        db.commit()
                except Exception as e:
                    print(f"Error updating sample inventory: {e}")
                    
    return {
        "status": "success",
        "message": f"Interaction logged successfully for HCP ID {hcp_id}.",
        "interaction_id": interaction.id,
        "interaction": {
            "id": interaction.id,
            "hcp_id": interaction.hcp_id,
            "interaction_type": interaction.interaction_type,
            "date": interaction.date,
            "time": interaction.time,
            "attendees": interaction.attendees,
            "topics_discussed": interaction.topics_discussed,
            "sentiment": interaction.sentiment,
            "materials_shared": interaction.materials_shared,
            "samples_distributed": interaction.samples_distributed,
            "outcomes": interaction.outcomes,
            "follow_up_actions": interaction.follow_up_actions,
            "suggested_follow_ups": interaction.suggested_follow_ups
        }
    }

def edit_interaction_tool(db: Session, interaction_id: int, updates: Dict[str, Any]) -> Dict[str, Any]:
    """Tool to edit/update an existing interaction."""
    interaction = db.query(Interaction).filter(Interaction.id == interaction_id).first()
    if not interaction:
        return {"status": "error", "message": f"Interaction ID {interaction_id} not found."}
        
    for field, value in updates.items():
        if hasattr(interaction, field) and value is not None:
            setattr(interaction, field, value)
            
    db.commit()
    db.refresh(interaction)
    return {
        "status": "success",
        "message": f"Interaction ID {interaction_id} updated successfully.",
        "interaction": {
            "id": interaction.id,
            "hcp_id": interaction.hcp_id,
            "interaction_type": interaction.interaction_type,
            "date": interaction.date,
            "time": interaction.time,
            "attendees": interaction.attendees,
            "topics_discussed": interaction.topics_discussed,
            "sentiment": interaction.sentiment,
            "materials_shared": interaction.materials_shared,
            "samples_distributed": interaction.samples_distributed,
            "outcomes": interaction.outcomes,
            "follow_up_actions": interaction.follow_up_actions,
            "suggested_follow_ups": interaction.suggested_follow_ups
        }
    }

def recommend_materials_tool(db: Session, topics: str, specialty: Optional[str] = None) -> List[Dict[str, Any]]:
    """Tool to recommend marketing and clinical materials based on topics discussed."""
    all_materials = db.query(Material).all()
    recommendations = []
    
    topics_lower = topics.lower()
    for mat in all_materials:
        # Simple keyword matching
        keywords = mat.name.lower().split() + mat.description.lower().split()
        match_score = sum(1 for kw in keywords if kw in topics_lower and len(kw) > 3)
        
        # Boost based on specialty mapping
        if specialty:
            specialty_lower = specialty.lower()
            if "onco" in specialty_lower and "onco" in mat.name.lower():
                match_score += 3
            if "cardio" in specialty_lower and "cardio" in mat.name.lower():
                match_score += 3
            if "neuro" in specialty_lower and "neuro" in mat.name.lower():
                match_score += 3
                
        if match_score > 0 or not topics: # If topics is empty, return a default set
            recommendations.append({
                "id": mat.id,
                "name": mat.name,
                "category": mat.category,
                "description": mat.description,
                "score": match_score
            })
            
    # Sort by score descending
    recommendations.sort(key=lambda x: x["score"], reverse=True)
    return recommendations[:3]

def schedule_followup_tool(db: Session, hcp_id: int, description: str, due_date: str) -> Dict[str, Any]:
    """Tool to schedule a follow-up action/task with an HCP."""
    hcp = db.query(HCP).filter(HCP.id == hcp_id).first()
    if not hcp:
        return {"status": "error", "message": f"HCP ID {hcp_id} not found."}
        
    task = Task(
        hcp_id=hcp_id,
        description=description,
        due_date=due_date,
        status="Pending"
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    
    return {
        "status": "success",
        "message": f"Task scheduled for Dr. {hcp.name}: '{description}' due by {due_date}.",
        "task": {
            "id": task.id,
            "hcp_id": task.hcp_id,
            "hcp_name": hcp.name,
            "description": task.description,
            "due_date": task.due_date,
            "status": task.status
        }
    }

def summarize_interaction_tool(db: Session, text: str) -> Dict[str, Any]:
    """Tool to summarize raw notes or a conversation, extracting products and follow-up tasks."""
    text_lower = text.lower()
    
    # 1. Summarize content
    summary = "Discussion regarding products, feedback, and scheduling follow-up items."
    if "oncoboost" in text_lower or "cardioshield" in text_lower or "neuroguard" in text_lower:
        products = []
        if "oncoboost" in text_lower: products.append("Oncoboost")
        if "cardioshield" in text_lower: products.append("Cardioshield")
        if "neuroguard" in text_lower: products.append("Neuroguard")
        summary = f"Interaction discussing efficacy, safety, and inventory logistics for {', '.join(products)}."
        
    # 2. Extract sentiment
    positive_words = ["positive", "good", "happy", "interested", "excited", "liked", "great", "willing"]
    negative_words = ["negative", "unhappy", "concerned", "refused", "disliked", "complained", "objected"]
    pos_count = sum(1 for w in positive_words if w in text_lower)
    neg_count = sum(1 for w in negative_words if w in text_lower)
    sentiment = "Positive" if pos_count > neg_count else "Negative" if neg_count > pos_count else "Neutral"
    
    # 3. Extract follow-ups
    suggested = []
    if "oncoboost" in text_lower:
        suggested.append("+ Send Oncoboost Phase III PDF")
        suggested.append("+ Schedule oncologist advisory board invite")
    if "cardioshield" in text_lower or "call" in text_lower:
        suggested.append("+ Send Cardioshield dosage guidelines")
    suggested.append("+ Schedule follow-up meeting in 2 weeks")
    
    return {
        "status": "success",
        "summary": summary,
        "sentiment": sentiment,
        "suggested_follow_ups": ", ".join(suggested)
    }

# ---------------------------------------------------------
# Entity Extraction and Summarization Logic
# ---------------------------------------------------------

def heuristic_nlp_parse(text: str, db: Session) -> Dict[str, Any]:
    """Fallback high-fidelity parser that uses heuristics to extract CRM fields from conversational logs."""
    parsed = {
        "hcp_id": None,
        "hcp_name": "",
        "interaction_type": "Meeting",
        "date": datetime.today().strftime("%Y-%m-%d"),
        "time": datetime.now().strftime("%H:%M"),
        "attendees": "",
        "topics_discussed": "",
        "sentiment": "Neutral",
        "materials_shared": "",
        "samples_distributed": "",
        "outcomes": "",
        "follow_up_actions": "",
        "suggested_follow_ups": ""
    }
    
    # 1. Search for HCP Name in DB
    all_hcps = db.query(HCP).all()
    matched_hcp = None
    for h in all_hcps:
        # Search for first/last name or full name
        name_parts = h.name.lower().replace("dr.", "").strip().split()
        text_lower = text.lower()
        if h.name.lower() in text_lower or all(part in text_lower for part in name_parts if len(part) > 2):
            matched_hcp = h
            break
            
    if matched_hcp:
        parsed["hcp_id"] = matched_hcp.id
        parsed["hcp_name"] = matched_hcp.name
        parsed["attendees"] = f"{matched_hcp.name}, Representative"
    else:
        # Try regex search for names
        name_match = re.search(r"(?:Dr\.|doctor)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)", text)
        if name_match:
            parsed["hcp_name"] = "Dr. " + name_match.group(1)
            parsed["attendees"] = f"{parsed['hcp_name']}, Representative"
            
    # 2. Extract Sentiment
    positive_words = ["positive", "good", "happy", "interested", "excited", "liked", "great", "willing"]
    negative_words = ["negative", "unhappy", "concerned", "refused", "disliked", "complained", "objected"]
    text_lower = text.lower()
    pos_count = sum(1 for w in positive_words if w in text_lower)
    neg_count = sum(1 for w in negative_words if w in text_lower)
    if pos_count > neg_count:
        parsed["sentiment"] = "Positive"
    elif neg_count > pos_count:
        parsed["sentiment"] = "Negative"
    else:
        parsed["sentiment"] = "Neutral"

    # 3. Extract Interaction Type
    if "call" in text_lower:
        parsed["interaction_type"] = "Call"
    elif "email" in text_lower:
        parsed["interaction_type"] = "Email"
    elif "lunch" in text_lower or "dinner" in text_lower or "meeting" in text_lower:
        parsed["interaction_type"] = "Meeting"
        
    # 4. Extract Date and Time
    today_str = datetime.today().strftime("%Y-%m-%d")
    if "yesterday" in text_lower:
        from datetime import timedelta
        parsed["date"] = (datetime.today() - timedelta(days=1)).strftime("%Y-%m-%d")
    elif "today" in text_lower:
        parsed["date"] = today_str
    else:
        # search for YYYY-MM-DD
        date_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
        if date_match:
            parsed["date"] = date_match.group(1)
            
    time_match = re.search(r"\b(\d{1,2}:\d{2})\s*(?:AM|PM|am|pm)?\b", text)
    if time_match:
        parsed["time"] = time_match.group(1)
    else:
        time_word_match = re.search(r"\b(\d{1,2})\s*(?:AM|PM|am|pm)\b", text)
        if time_word_match:
            hour = int(time_word_match.group(1))
            if "pm" in text_lower and hour < 12:
                hour += 12
            parsed["time"] = f"{hour:02d}:00"

    # 5. Topics Discussed
    topics = []
    if "oncoboost" in text_lower:
        topics.append("Oncoboost efficacy, clinical indicators")
    if "cardioshield" in text_lower:
        topics.append("Cardioshield dosing and patient safety")
    if "neuroguard" in text_lower:
        topics.append("Neuroguard side-effect profiles")
    if "trial" in text_lower or "study" in text_lower or "efficacy" in text_lower:
        topics.append("Clinical trials efficacy and safety benchmarks")
    parsed["topics_discussed"] = ", ".join(topics) if topics else "HCP interaction and product feedback discussion"

    # 6. Materials Shared
    shared = []
    if "brochure" in text_lower or "infographic" in text_lower:
        shared.append("Cardioshield Brochure")
    if "pdf" in text_lower or "study" in text_lower or "efficacy data" in text_lower:
        shared.append("Oncoboost Phase III PDF")
    if "safety study" in text_lower or "tolerance" in text_lower:
        shared.append("Neuroguard Safety Study")
    parsed["materials_shared"] = ", ".join(shared) if shared else ""

    # 7. Samples Distributed
    # look for patterns like "3 samples of X" or "5 Cardioshield"
    samples_list = []
    all_samples = db.query(Sample).all()
    for sample in all_samples:
        s = sample.name
        s_short = s.split()[0].lower()
        if s_short in text_lower:
            # We escape the short name to prevent regex inject errors
            escaped_short = re.escape(s_short)
            match = re.search(r"(\d+)\s*(?:samples?|units?)?\s*(?:of)?\s*" + escaped_short, text_lower)
            if match:
                qty = match.group(1)
                samples_list.append(f"{s}: {qty}")
            else:
                samples_list.append(f"{s}: 2") # default
    parsed["samples_distributed"] = ", ".join(samples_list) if samples_list else ""

    # 8. Outcomes and Follow-up Actions
    outcomes = []
    actions = []
    if "interested" in text_lower or "positive" in text_lower:
        outcomes.append("HCP showed high interest in the discussed product.")
    if "request" in text_lower or "asked for" in text_lower:
        req_match = re.search(r"(?:asked for|requested)\s+([^.]+)", text_lower)
        if req_match:
            outcomes.append(f"HCP requested: {req_match.group(1).strip()}")
            
    if "meet again" in text_lower or "follow up" in text_lower or "call in" in text_lower:
        actions.append("Follow up with HCP as requested.")
        
    parsed["outcomes"] = ". ".join(outcomes) if outcomes else "Discussed product details and answered HCP inquiries."
    parsed["follow_up_actions"] = ". ".join(actions) if actions else "Maintain ongoing communication."

    # 9. AI Suggested Follow-ups
    sugg = []
    if "oncoboost" in text_lower:
        sugg.append("+ Send Oncoboost Phase III PDF")
        sugg.append("+ Schedule oncologist advisory board invite")
    if "cardioshield" in text_lower or "call" in text_lower:
        sugg.append("+ Send Cardioshield dosage guidelines")
    sugg.append("+ Schedule follow-up meeting in 2 weeks")
    parsed["suggested_follow_ups"] = ", ".join(sugg)

    return parsed

# ---------------------------------------------------------
# LangGraph Workflow Implementation
# ---------------------------------------------------------

def check_keys_and_call_groq(prompt: str, api_key: str, model: str = "gemma2-9b-it") -> str:
    """Invokes Groq HTTP API directly to query gemma2-9b-it or llama-3.3-70b-versatile."""
    import urllib.request
    import urllib.error
    
    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "You are a professional life science CRM assistant. Parse interaction inputs and return valid JSON format matching standard fields."},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"}
    }
    
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            return res_data["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"Groq API call failed: {e}. Falling back to heuristic parser.")
        return ""

def agent_node(state: AgentState) -> AgentState:
    """LangGraph node representing the Agent reasoning step."""
    messages = state["messages"]
    last_user_message = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    
    db = SessionLocal()
    try:
        api_key = os.environ.get("GROQ_API_KEY", "")
        parsed_fields = {}
        is_mock = True
        tools_called = []
        
        msg_lower = last_user_message.lower()
        
        # 1. SEARCH INTENT
        if any(w in msg_lower for w in ["search", "find", "who is", "profile", "specialty", "lookup"]):
            tools_called.append("Search HCP")
            query = last_user_message.replace("search", "").replace("find", "").replace("who is", "").replace("profile", "").replace("lookup", "").strip("? .")
            if not query:
                query = "Sarah"
            results = search_hcp_tool(db, query)
            if results:
                state["reply"] = f"I found the following HCP(s) matching '{query}':\n\n" + \
                                 "\n".join([f"- **{h['name']}** ({h['specialty']} at {h['hospital']})" for h in results])
            else:
                state["reply"] = f"I couldn't find any HCP matching '{query}' in our database."
            state["form_state"] = {}
            state["tools_called"] = tools_called
            state["next_step"] = "end"
            return state

        # 2. EDIT INTENT
        elif any(w in msg_lower for w in ["edit", "update", "modify", "change record", "correct log"]):
            tools_called.append("Edit Interaction")
            id_match = re.search(r"(?:interaction|id|record)\s*#?\s*(\d+)", msg_lower)
            int_id = int(id_match.group(1)) if id_match else None
            
            if not int_id:
                latest = db.query(Interaction).order_by(Interaction.created_at.desc()).first()
                int_id = latest.id if latest else None
                
            if int_id:
                updates = {}
                if "positive" in msg_lower: updates["sentiment"] = "Positive"
                elif "negative" in msg_lower: updates["sentiment"] = "Negative"
                elif "neutral" in msg_lower: updates["sentiment"] = "Neutral"
                
                if "call" in msg_lower: updates["interaction_type"] = "Call"
                elif "email" in msg_lower: updates["interaction_type"] = "Email"
                elif "meeting" in msg_lower: updates["interaction_type"] = "Meeting"
                
                res = edit_interaction_tool(db, int_id, updates)
                state["reply"] = f"I've invoked the Edit tool to update interaction record #{int_id}. {res['message']}"
                state["form_state"] = res.get("interaction", {})
            else:
                state["reply"] = "I couldn't identify which interaction record you want to update. Please specify the interaction ID."
                state["form_state"] = {}
            state["tools_called"] = tools_called
            state["next_step"] = "end"
            return state

        # 3. FOLLOW-UP INTENT
        elif any(w in msg_lower for w in ["schedule", "follow up", "task", "remind", "due"]):
            tools_called.append("Follow-up Action")
            hcp = db.query(HCP).first()
            for h in db.query(HCP).all():
                if h.name.lower() in msg_lower or h.name.lower().replace("dr.", "").strip() in msg_lower:
                    hcp = h
                    break
            
            desc = "Send materials and follow up"
            desc_match = re.search(r"(?:task|remind|schedule)\s+(?:to\s+)?([^.due]+)", msg_lower)
            if desc_match:
                desc = desc_match.group(1).strip()
                
            due_date = datetime.today().strftime("%Y-%m-%d")
            date_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", msg_lower)
            if date_match:
                due_date = date_match.group(1)
                
            res = schedule_followup_tool(db, hcp.id, desc, due_date)
            state["reply"] = f"I've scheduled a new follow-up task: '{desc}' due by {due_date} for {hcp.name}."
            state["form_state"] = {}
            state["tools_called"] = tools_called
            state["next_step"] = "end"
            return state

        # 4. LOG/SUMMARY INTENT (DEFAULT)
        else:
            tools_called.append("Summarize Interaction")
            tools_called.append("Log Interaction")
            
            summary_res = summarize_interaction_tool(db, last_user_message)
            
            if api_key:
                prompt = f"""
                Analyze the following medical sales representative's notes or message. Extract the following properties:
                - hcp_name: Name of the doctor/HCP (e.g., Dr. John Smith)
                - interaction_type: Meeting, Call, Email, or Other
                - date: Date in YYYY-MM-DD
                - time: Time in HH:MM
                - attendees: Names of attendees
                - topics_discussed: Summary of discussion topics
                - sentiment: Positive, Neutral, or Negative
                - materials_shared: Brochures or PDFs shared
                - samples_distributed: Format: 'Sample Name: Quantity'
                - outcomes: Key takeaways
                - follow_up_actions: Actions required
                - suggested_follow_ups: Add suggestions starting with '+' (e.g., '+ Schedule meeting in 2 weeks')
                
                Text: "{last_user_message}"
                Return a JSON object containing these exact keys.
                """
                model = "gemma2-9b-it"
                llm_response = check_keys_and_call_groq(prompt, api_key, model)
                if llm_response:
                    try:
                        parsed_fields = json.loads(llm_response)
                        is_mock = False
                    except Exception:
                        pass
                        
            if not parsed_fields:
                parsed_fields = heuristic_nlp_parse(last_user_message, db)
                
            # Apply summary output parameters
            parsed_fields["suggested_follow_ups"] = summary_res["suggested_follow_ups"]
            parsed_fields["sentiment"] = summary_res["sentiment"]
            if not parsed_fields.get("outcomes") or parsed_fields["outcomes"] == "Discussed product details and answered HCP inquiries.":
                parsed_fields["outcomes"] = summary_res["summary"]
                
            hcp_id = None
            if parsed_fields.get("hcp_name"):
                matched_hcp = db.query(HCP).filter(HCP.name.like(f"%{parsed_fields['hcp_name']}%")).first()
                if matched_hcp:
                    hcp_id = matched_hcp.id
                    parsed_fields["hcp_id"] = matched_hcp.id
                    parsed_fields["hcp_name"] = matched_hcp.name
                    
            recommended = []
            if parsed_fields.get("topics_discussed"):
                # FIX: Added None guard before accessing .specialty
                hcp_obj = db.query(HCP).filter(HCP.id == hcp_id).first() if hcp_id else None
                h_specialty = hcp_obj.specialty if hcp_obj else None
                recommended = recommend_materials_tool(db, parsed_fields["topics_discussed"], h_specialty)
                
            hcp_str = f"Dr. {parsed_fields['hcp_name']}" if parsed_fields.get('hcp_name') else "the HCP"
            mode_str = " (LLM Mode)" if not is_mock else " (Mock NLP Mode)"
            
            reply = f"I've analyzed your notes{mode_str} and extracted the interaction details for {hcp_str}. The form is updated!"
            if hcp_id:
                reply += " HCP matched in DB."
                if recommended:
                    reply += f" Recommended materials: {', '.join([r['name'] for r in recommended])}."
            else:
                reply += " Note: I couldn't match the HCP in our database. Please select them manually."
                
            state["form_state"] = parsed_fields
            state["hcp_id"] = hcp_id
            state["reply"] = reply
            state["tools_called"] = tools_called
            state["next_step"] = "end"
            
    finally:
        db.close()
        
    return state

# ---------------------------------------------------------
# Compile LangGraph State Machine Workflow
# ---------------------------------------------------------
from langgraph.graph import StateGraph, END

def run_agent_workflow(user_prompt: str, history: List[Dict[str, str]] = None) -> Dict[str, Any]:
    """Runs the LangGraph agent state graph to process a conversational interaction logging request."""
    if history is None:
        history = []
        
    messages = history + [{"role": "user", "content": user_prompt}]
    
    # Initialize StateGraph
    workflow = StateGraph(AgentState)
    
    # Add Nodes
    workflow.add_node("agent", agent_node)
    
    # Set Entry Point
    workflow.set_entry_point("agent")
    
    # Add transition edges
    workflow.add_conditional_edges(
        "agent",
        lambda x: x["next_step"],
        {
            "end": END
        }
    )
    
    app = workflow.compile()
    
    # Execute Graph
    initial_state = {
        "messages": messages,
        "form_state": {},
        "hcp_id": None,
        "extracted_info": {},
        "tools_called": [],
        "next_step": "agent",
        "reply": ""
    }
    
    final_output = app.invoke(initial_state)
    return {
        "reply": final_output["reply"],
        "form_state": final_output["form_state"],
        "tools_called": final_output["tools_called"]
    }
