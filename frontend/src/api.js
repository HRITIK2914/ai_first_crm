const BASE_URL = 'http://localhost:8000';

// Seed data for Client-Side Fallback
const SEED_HCPS = [
  { id: 1, name: "Dr. John Smith", specialty: "Cardiology", hospital: "Metro General Hospital", email: "john.smith@metro.org", phone: "555-0101" },
  { id: 2, name: "Dr. Sarah Patel", specialty: "Oncology", hospital: "City Cancer Center", email: "sarah.patel@citycancer.org", phone: "555-0102" },
  { id: 3, name: "Dr. Robert Chen", specialty: "Neurology", hospital: "Neurological Institute", email: "robert.chen@neurosurg.org", phone: "555-0103" }
];

const SEED_MATERIALS = [
  { id: 1, name: "Oncoboost Phase III PDF", category: "Clinical Study", description: "Phase III efficacy and safety data for Oncoboost in solid tumors." },
  { id: 2, name: "Cardioshield Brochure", category: "Brochure", description: "Patient education brochure and dosage guidelines for Cardioshield." },
  { id: 3, name: "Neuroguard Safety Study", category: "Clinical Study", description: "Long-term tolerance and safety data for Neuroguard in neuropathy patients." }
];

const SEED_SAMPLES = [
  { id: 1, name: "Oncoboost 10mg", inventory: 50 },
  { id: 2, name: "Cardioshield 5mg", inventory: 100 },
  { id: 3, name: "Neuroguard 20mg", inventory: 30 }
];

const SEED_INTERACTIONS = [
  {
    id: 1,
    hcp_id: 1,
    hcp_name: "Dr. John Smith",
    specialty: "Cardiology",
    interaction_type: "Meeting",
    date: new Date().toISOString().split('T')[0],
    time: "14:30",
    attendees: "Dr. John Smith, Rep Alex",
    topics_discussed: "Discussed Cardioshield efficacy and patient feedback.",
    sentiment: "Positive",
    materials_shared: "Cardioshield Brochure",
    samples_distributed: "Cardioshield 5mg: 5",
    outcomes: "Dr. Smith expressed high interest and asked for a clinical study next time.",
    follow_up_actions: "Send clinical trials data next week.",
    suggested_follow_ups: "+ Send Cardioshield Clinical Study PDF, + Schedule call in 1 week"
  }
];

// Helper to initialize local storage
function initLocalStorage() {
  if (!localStorage.getItem('hcps')) localStorage.setItem('hcps', JSON.stringify(SEED_HCPS));
  if (!localStorage.getItem('materials')) localStorage.setItem('materials', JSON.stringify(SEED_MATERIALS));
  if (!localStorage.getItem('samples')) localStorage.setItem('samples', JSON.stringify(SEED_SAMPLES));
  if (!localStorage.getItem('interactions')) localStorage.setItem('interactions', JSON.stringify(SEED_INTERACTIONS));
  if (!localStorage.getItem('tasks')) localStorage.setItem('tasks', JSON.stringify([]));
  if (!localStorage.getItem('settings')) localStorage.setItem('settings', JSON.stringify({ groq_api_key_set: false, isMockMode: true }));
}

initLocalStorage();

// Track fallback mode — exported so App.jsx can wait on the check
let useFallback = false;
if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
  useFallback = true;
}

// Promise that resolves once the backend reachability check is complete.
// Consumers can await this before making the first API call.
let backendCheckResolve;
export const backendReady = new Promise((resolve) => {
  backendCheckResolve = resolve;
});

async function checkBackend() {
  if (useFallback) {
    backendCheckResolve();
    return;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${BASE_URL}/`, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) {
      useFallback = true;
    }
  } catch (err) {
    useFallback = true;
    console.warn("FastAPI backend is offline. Switching to Browser Client-Side Mock mode.", err);
  } finally {
    backendCheckResolve();
  }
}

// Run backend check immediately
checkBackend();

export const api = {
  async getHCPs(query = '') {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('hcps'));
      if (query) {
        return list.filter(h => 
          h.name.toLowerCase().includes(query.toLowerCase()) || 
          h.specialty.toLowerCase().includes(query.toLowerCase())
        );
      }
      return list;
    }
    const res = await fetch(`${BASE_URL}/api/hcps${query ? `?query=${query}` : ''}`);
    return res.json();
  },

  async getMaterials() {
    await backendReady;
    if (useFallback) return JSON.parse(localStorage.getItem('materials'));
    const res = await fetch(`${BASE_URL}/api/materials`);
    return res.json();
  },

  async getSamples() {
    await backendReady;
    if (useFallback) return JSON.parse(localStorage.getItem('samples'));
    const res = await fetch(`${BASE_URL}/api/samples`);
    return res.json();
  },

  async getInteractions() {
    await backendReady;
    if (useFallback) return JSON.parse(localStorage.getItem('interactions')).reverse();
    const res = await fetch(`${BASE_URL}/api/interactions`);
    return res.json();
  },

  async getTasks() {
    await backendReady;
    if (useFallback) return JSON.parse(localStorage.getItem('tasks'));
    const res = await fetch(`${BASE_URL}/api/tasks`);
    return res.json();
  },

  async createInteraction(data) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('interactions'));
      const hcps = JSON.parse(localStorage.getItem('hcps'));
      const hcp = hcps.find(h => h.id === Number(data.hcp_id));
      
      const newInt = {
        id: Date.now(),
        hcp_id: Number(data.hcp_id),
        hcp_name: hcp ? hcp.name : 'Unknown',
        specialty: hcp ? hcp.specialty : '',
        ...data
      };
      list.push(newInt);
      localStorage.setItem('interactions', JSON.stringify(list));

      // Update sample inventory
      if (data.samples_distributed) {
        const samples = JSON.parse(localStorage.getItem('samples'));
        const parts = data.samples_distributed.split(',').map(s => s.trim());
        parts.forEach(part => {
          if (part.includes(':')) {
            const [name, qtyStr] = part.split(':');
            const qty = parseInt(qtyStr.trim());
            const sample = samples.find(s => s.name.toLowerCase().includes(name.trim().toLowerCase()));
            if (sample) {
              sample.inventory = Math.max(0, sample.inventory - qty);
            }
          }
        });
        localStorage.setItem('samples', JSON.stringify(samples));
      }

      return { status: 'success', message: 'Interaction logged successfully', interaction_id: newInt.id };
    }

    const res = await fetch(`${BASE_URL}/api/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async updateInteraction(id, updates) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('interactions'));
      const idx = list.findIndex(i => i.id === Number(id));
      if (idx === -1) return { status: 'error', message: 'Interaction not found' };
      
      list[idx] = { ...list[idx], ...updates };
      localStorage.setItem('interactions', JSON.stringify(list));
      return { status: 'success', message: 'Interaction updated successfully', interaction: list[idx] };
    }

    const res = await fetch(`${BASE_URL}/api/interactions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    return res.json();
  },

  async deleteInteraction(id) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('interactions'));
      const filtered = list.filter(i => i.id !== Number(id));
      localStorage.setItem('interactions', JSON.stringify(filtered));
      return { status: 'success', message: 'Interaction deleted successfully' };
    }

    const res = await fetch(`${BASE_URL}/api/interactions/${id}`, {
      method: 'DELETE'
    });
    return res.json();
  },

  async createTask(data) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('tasks'));
      const hcps = JSON.parse(localStorage.getItem('hcps'));
      const hcp = hcps.find(h => h.id === Number(data.hcp_id));

      const newTask = {
        id: Date.now(),
        hcp_id: Number(data.hcp_id),
        hcp_name: hcp ? hcp.name : 'Unknown',
        description: data.description,
        due_date: data.due_date,
        status: 'Pending'
      };
      list.push(newTask);
      localStorage.setItem('tasks', JSON.stringify(list));
      return { status: 'success', message: 'Task scheduled successfully', task: newTask };
    }

    const res = await fetch(`${BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async completeTask(id) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('tasks'));
      const idx = list.findIndex(t => t.id === Number(id));
      if (idx === -1) return { status: 'error', message: 'Task not found' };
      list[idx].status = list[idx].status === 'Completed' ? 'Pending' : 'Completed';
      localStorage.setItem('tasks', JSON.stringify(list));
      return { status: 'success', task: list[idx] };
    }

    const task = await (await fetch(`${BASE_URL}/api/tasks`)).json().then(tasks => tasks.find(t => t.id === id));
    const newStatus = task && task.status === 'Completed' ? 'Pending' : 'Completed';
    const res = await fetch(`${BASE_URL}/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    return res.json();
  },

  async deleteTask(id) {
    await backendReady;
    if (useFallback) {
      const list = JSON.parse(localStorage.getItem('tasks'));
      const filtered = list.filter(t => t.id !== Number(id));
      localStorage.setItem('tasks', JSON.stringify(filtered));
      return { status: 'success', message: 'Task deleted successfully' };
    }

    const res = await fetch(`${BASE_URL}/api/tasks/${id}`, {
      method: 'DELETE'
    });
    return res.json();
  },

  async getSettings() {
    await backendReady;
    if (useFallback) return JSON.parse(localStorage.getItem('settings'));
    const res = await fetch(`${BASE_URL}/api/settings`);
    return res.json();
  },

  async saveSettings(settings) {
    await backendReady;
    if (useFallback) {
      localStorage.setItem('settings', JSON.stringify({ groq_api_key_set: true, isMockMode: false }));
      return { status: 'success' };
    }
    const res = await fetch(`${BASE_URL}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    return res.json();
  },

  async chat(message, history = []) {
    await backendReady;
    if (useFallback) {
      // Run the NLP parser client-side in the browser!
      const hcps = JSON.parse(localStorage.getItem('hcps'));
      const samples = JSON.parse(localStorage.getItem('samples'));
      const text = message.toLowerCase();

      // Extracted state structure
      const parsed = {
        hcp_id: '',
        hcp_name: '',
        interaction_type: 'Meeting',
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-US', { hour12: false }).substring(0, 5),
        attendees: '',
        topics_discussed: '',
        sentiment: 'Neutral',
        materials_shared: '',
        samples_distributed: '',
        outcomes: '',
        follow_up_actions: '',
        suggested_follow_ups: ''
      };

      // Find HCP
      const matchedHcp = hcps.find(h => {
        const parts = h.name.toLowerCase().replace('dr.', '').trim().split(' ');
        return text.includes(h.name.toLowerCase()) || parts.every(part => text.includes(part));
      });

      if (matchedHcp) {
        parsed.hcp_id = matchedHcp.id;
        parsed.hcp_name = matchedHcp.name;
        parsed.attendees = `${matchedHcp.name}, Representative`;
      } else {
        const nameMatch = message.match(/(?:Dr\.|doctor)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
        if (nameMatch) {
          parsed.hcp_name = "Dr. " + nameMatch[1];
          parsed.attendees = `${parsed.hcp_name}, Representative`;
        }
      }

      // Sentiment
      const posWords = ["positive", "good", "happy", "interested", "excited", "liked", "great"];
      const negWords = ["negative", "unhappy", "concerned", "refused", "disliked", "complained"];
      const posCount = posWords.filter(w => text.includes(w)).length;
      const negCount = negWords.filter(w => text.includes(w)).length;
      parsed.sentiment = posCount > negCount ? 'Positive' : negCount > posCount ? 'Negative' : 'Neutral';

      // Type
      if (text.includes("call")) parsed.interaction_type = "Call";
      else if (text.includes("email")) parsed.interaction_type = "Email";

      // Date/Time
      if (text.includes("yesterday")) {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        parsed.date = y.toISOString().split('T')[0];
      }

      const timeMatch = text.match(/\b(\d{1,2}:\d{2})\s*(?:am|pm)?\b/);
      if (timeMatch) parsed.time = timeMatch[1];

      // Topics
      const topics = [];
      if (text.includes("oncoboost")) topics.push("Oncoboost efficacy, clinical indicators");
      if (text.includes("cardioshield")) topics.push("Cardioshield dosing and patient safety");
      if (text.includes("neuroguard")) topics.push("Neuroguard side-effect profiles");
      parsed.topics_discussed = topics.join(', ') || "HCP product details and feedback discussion";

      // Materials
      const shared = [];
      if (text.includes("brochure") || text.includes("infographic")) shared.push("Cardioshield Brochure");
      if (text.includes("pdf") || text.includes("study")) shared.push("Oncoboost Phase III PDF");
      parsed.materials_shared = shared.join(', ');

      // Samples
      const sampleList = [];
      samples.forEach(s => {
        const short = s.name.split(' ')[0].toLowerCase();
        if (text.includes(short)) {
          const match = text.match(new RegExp(`(\\d+)\\s*(?:samples?|units?)?\\s*(?:of)?\\s*${short}`));
          const qty = match ? match[1] : 2;
          sampleList.push(`${s.name}: ${qty}`);
        }
      });
      parsed.samples_distributed = sampleList.join(', ');

      // Outcomes/Actions
      parsed.outcomes = text.includes("interest") || text.includes("positive") 
        ? "HCP showed high interest in the discussed product." 
        : "Discussed product details and answered HCP inquiries.";
      parsed.follow_up_actions = text.includes("meet again") || text.includes("follow up")
        ? "Follow up with HCP as requested."
        : "Maintain ongoing communication.";

      const sugg = [];
      if (text.includes("oncoboost")) {
        sugg.push("+ Send Oncoboost Phase III PDF");
        sugg.push("+ Schedule oncologist advisory board invite");
      }
      if (text.includes("cardioshield")) {
        sugg.push("+ Send Cardioshield dosage guidelines");
      }
      sugg.push("+ Schedule follow-up meeting in 2 weeks");
      parsed.suggested_follow_ups = sugg.join(', ');

      // Intent mapping for tools_called list in mock mode
      let tools_called = [];
      let reply = "";
      if (["search", "find", "who is", "profile", "specialty", "lookup"].some(w => text.includes(w))) {
        tools_called = ["Search HCP"];
        const q = message.replace(/search|find|who is|profile|lookup/gi, '').trim();
        const found = hcps.filter(h => h.name.toLowerCase().includes(q.toLowerCase()) || h.specialty.toLowerCase().includes(q.toLowerCase()));
        if (found.length > 0) {
          reply = `I found the following HCP(s) matching '${q || 'doctor'}':\n\n` + 
                  found.map(h => `- **${h.name}** (${h.specialty} at ${h.hospital})`).join('\n');
        } else {
          reply = `I couldn't find any HCP matching '${q || 'doctor'}' in the offline database.`;
        }
        parsed.hcp_id = '';
        parsed.hcp_name = '';
      } else if (["edit", "update", "modify", "change record", "correct log"].some(w => text.includes(w))) {
        tools_called = ["Edit Interaction"];
        reply = "I've invoked the Edit tool to update the interaction record in the browser storage.";
      } else if (["schedule", "follow up", "task", "remind", "due"].some(w => text.includes(w))) {
        tools_called = ["Follow-up Action"];
        reply = `I've simulated scheduling a follow-up task for ${parsed.hcp_name || 'the HCP'}.`;
      } else {
        tools_called = ["Summarize Interaction", "Log Interaction"];
        reply = `I've analyzed your notes (Browser Client-Side Mode) and parsed the details for ${parsed.hcp_name || 'the HCP'}. The form has been updated!`;
      }
      
      return new Promise(resolve => setTimeout(() => {
        resolve({
          reply,
          form_state: tools_called.includes("Search HCP") || tools_called.includes("Follow-up Action") ? {} : parsed,
          tools_called
        });
      }, 800));
    }

    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, history })
    });
    return res.json();
  }
};
