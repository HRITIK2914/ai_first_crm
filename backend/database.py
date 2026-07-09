import os
from datetime import datetime
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./crm.db")

# If it's a mysql database and doesn't specify driver, default to pymysql
if DATABASE_URL.startswith("mysql://"):
    DATABASE_URL = DATABASE_URL.replace("mysql://", "mysql+pymysql://")

connect_args = {}
if "sqlite" in DATABASE_URL:
    connect_args = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class HCP(Base):
    __tablename__ = "hcps"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    specialty = Column(String(100), nullable=False)
    hospital = Column(String(100), nullable=False)
    email = Column(String(100))
    phone = Column(String(50))

class Material(Base):
    __tablename__ = "materials"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False) # e.g., 'Brochure', 'Clinical Study', 'Infographic'
    description = Column(String(200))

class Sample(Base):
    __tablename__ = "samples"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    inventory = Column(Integer, default=0)

class Interaction(Base):
    __tablename__ = "interactions"
    id = Column(Integer, primary_key=True, index=True)
    hcp_id = Column(Integer, ForeignKey("hcps.id"), nullable=False)
    interaction_type = Column(String(50), nullable=False) # Meeting, Call, Email, etc.
    date = Column(String(50), nullable=False) # YYYY-MM-DD
    time = Column(String(50), nullable=False) # HH:MM
    attendees = Column(String(200))
    topics_discussed = Column(Text)
    sentiment = Column(String(20), default="Neutral") # Positive, Neutral, Negative
    materials_shared = Column(Text) # JSON or comma-separated names
    samples_distributed = Column(Text) # JSON or comma-separated name:qty
    outcomes = Column(Text)
    follow_up_actions = Column(Text)
    suggested_follow_ups = Column(Text) # JSON or comma-separated suggestions
    created_at = Column(DateTime, default=datetime.utcnow)

    hcp = relationship("HCP")

class Task(Base):
    __tablename__ = "tasks"
    id = Column(Integer, primary_key=True, index=True)
    hcp_id = Column(Integer, ForeignKey("hcps.id"), nullable=False)
    description = Column(String(200), nullable=False)
    due_date = Column(String(50), nullable=False) # YYYY-MM-DD
    status = Column(String(20), default="Pending") # Pending, Completed

    hcp = relationship("HCP")

def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Seed HCPs if empty
        if db.query(HCP).count() == 0:
            db.add_all([
                HCP(name="Dr. John Smith", specialty="Cardiology", hospital="Metro General Hospital", email="john.smith@metro.org", phone="555-0101"),
                HCP(name="Dr. Sarah Patel", specialty="Oncology", hospital="City Cancer Center", email="sarah.patel@citycancer.org", phone="555-0102"),
                HCP(name="Dr. Robert Chen", specialty="Neurology", hospital="Neurological Institute", email="robert.chen@neurosurg.org", phone="555-0103")
            ])
            db.commit()

        # Seed Materials if empty
        if db.query(Material).count() == 0:
            db.add_all([
                Material(name="Oncoboost Phase III PDF", category="Clinical Study", description="Phase III efficacy and safety data for Oncoboost in solid tumors."),
                Material(name="Cardioshield Brochure", category="Brochure", description="Patient education brochure and dosage guidelines for Cardioshield."),
                Material(name="Neuroguard Safety Study", category="Clinical Study", description="Long-term tolerance and safety data for Neuroguard in neuropathy patients.")
            ])
            db.commit()

        # Seed Samples if empty
        if db.query(Sample).count() == 0:
            db.add_all([
                Sample(name="Oncoboost 10mg", inventory=50),
                Sample(name="Cardioshield 5mg", inventory=100),
                Sample(name="Neuroguard 20mg", inventory=30)
            ])
            db.commit()

        # Seed initial Interaction if empty
        if db.query(Interaction).count() == 0:
            hcp = db.query(HCP).first()
            if hcp:
                db.add(Interaction(
                    hcp_id=hcp.id,
                    interaction_type="Meeting",
                    date="2026-07-08",
                    time="14:30",
                    attendees="Dr. John Smith, Rep Alex",
                    topics_discussed="Discussed Cardioshield efficacy and patient feedback.",
                    sentiment="Positive",
                    materials_shared="Cardioshield Brochure",
                    samples_distributed="Cardioshield 5mg: 5",
                    outcomes="Dr. Smith expressed high interest and asked for a clinical study next time.",
                    follow_up_actions="Send clinical trials data next week.",
                    suggested_follow_ups="+ Send Cardioshield Clinical Study PDF, + Schedule call in 1 week"
                ))
                db.commit()

    finally:
        db.close()

if __name__ == "__main__":
    init_db()
    print("Database initialized and seeded.")
