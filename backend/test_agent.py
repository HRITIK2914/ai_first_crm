import os
import unittest
from datetime import datetime
from fastapi.testclient import TestClient

from database import engine, SessionLocal, Base, HCP, Interaction, Sample, Material, Task
from main import app
from agent import heuristic_nlp_parse, search_hcp_tool, log_interaction_tool, edit_interaction_tool, schedule_followup_tool, summarize_interaction_tool

class TestCRMAgentBackend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Bind database tables for local testing
        Base.metadata.create_all(bind=engine)
        cls.db = SessionLocal()
        
        # Ensure test data exists
        if cls.db.query(HCP).filter(HCP.name == "Test Doctor").count() == 0:
            cls.hcp = HCP(name="Test Doctor", specialty="Oncology", hospital="Test Clinic", email="test@test.com", phone="123")
            cls.db.add(cls.hcp)
            cls.db.commit()
            cls.db.refresh(cls.hcp)
        else:
            cls.hcp = cls.db.query(HCP).filter(HCP.name == "Test Doctor").first()
            
        if cls.db.query(Sample).filter(Sample.name == "Test Sample").count() == 0:
            cls.sample = Sample(name="Test Sample", inventory=20)
            cls.db.add(cls.sample)
            cls.db.commit()
            cls.db.refresh(cls.sample)
        else:
            cls.sample = cls.db.query(Sample).filter(Sample.name == "Test Sample").first()

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def setUp(self):
        self.client = TestClient(app)

    def test_hcp_search_tool(self):
        results = search_hcp_tool(self.db, "Test Doctor")
        self.assertGreater(len(results), 0)
        self.assertEqual(results[0]["name"], "Test Doctor")

    def test_nlp_parsing_heuristics(self):
        text = "Met with Test Doctor oncology specialist today at 10:30 AM. Discussed Oncoboost efficacy. She was positive and I shared brochure. Handed over 3 samples of Test Sample. Agreed to follow-up."
        parsed = heuristic_nlp_parse(text, self.db)
        
        self.assertEqual(parsed["hcp_name"], "Test Doctor")
        self.assertEqual(parsed["sentiment"], "Positive")
        self.assertEqual(parsed["interaction_type"], "Meeting")
        self.assertEqual(parsed["time"], "10:30")
        self.assertIn("Test Sample: 3", parsed["samples_distributed"])

    def test_log_interaction_tool(self):
        data = {
            "hcp_id": self.hcp.id,
            "interaction_type": "Call",
            "date": "2026-07-09",
            "time": "11:00",
            "attendees": "Test Doctor, Rep",
            "topics_discussed": "General follow-up call",
            "sentiment": "Neutral",
            "materials_shared": "None",
            "samples_distributed": "Test Sample: 2",
            "outcomes": "No outcomes",
            "follow_up_actions": "Call again next month",
            "suggested_follow_ups": ""
        }
        initial_inventory = self.sample.inventory
        
        res = log_interaction_tool(self.db, data)
        self.assertEqual(res["status"], "success")
        
        # Verify database record
        interaction = self.db.query(Interaction).filter(Interaction.id == res["interaction_id"]).first()
        self.assertIsNotNone(interaction)
        self.assertEqual(interaction.interaction_type, "Call")
        
        # Verify inventory decrease
        self.db.refresh(self.sample)
        self.assertEqual(self.sample.inventory, initial_inventory - 2)

    def test_edit_interaction_tool(self):
        # Log first
        data = {
            "hcp_id": self.hcp.id,
            "interaction_type": "Call",
            "date": "2026-07-09",
            "time": "12:00",
            "topics_discussed": "Original topic"
        }
        log_res = log_interaction_tool(self.db, data)
        int_id = log_res["interaction_id"]
        
        # Edit
        updates = {"topics_discussed": "Updated topic", "sentiment": "Positive"}
        edit_res = edit_interaction_tool(self.db, int_id, updates)
        
        self.assertEqual(edit_res["status"], "success")
        self.assertEqual(edit_res["interaction"]["topics_discussed"], "Updated topic")
        self.assertEqual(edit_res["interaction"]["sentiment"], "Positive")

    def test_schedule_followup_tool(self):
        res = schedule_followup_tool(self.db, self.hcp.id, "Send detailed clinic report", "2026-07-15")
        self.assertEqual(res["status"], "success")
        
        task = self.db.query(Task).filter(Task.id == res["task"]["id"]).first()
        self.assertIsNotNone(task)
        self.assertEqual(task.description, "Send detailed clinic report")
        self.assertEqual(task.due_date, "2026-07-15")

    def test_summarize_interaction_tool(self):
        text = "Met Dr. Sarah Patel to discuss Oncoboost Phase III. She was positive and wants a follow-up."
        res = summarize_interaction_tool(self.db, text)
        self.assertEqual(res["status"], "success")
        self.assertIn("Oncoboost", res["summary"])
        self.assertEqual(res["sentiment"], "Positive")
        self.assertIn("+ Schedule follow-up meeting in 2 weeks", res["suggested_follow_ups"])

    def test_api_chat(self):
        payload = {"message": "Hello, is Dr. Sarah Patel in the system?"}
        response = self.client.post("/api/chat", json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("reply", data)
        self.assertIn("form_state", data)

if __name__ == "__main__":
    unittest.main()
