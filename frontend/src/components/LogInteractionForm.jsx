import React, { useEffect, useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { setFormField, setFormFields, resetForm, setDataList } from '../store';
import { api } from '../api';
import { 
  User, Calendar, Clock, BookOpen, Gift, Users, FileText, 
  AlertCircle, Sparkles, Check, RefreshCw, Mic, X
} from 'lucide-react';

export default function LogInteractionForm({ onLoadInteractions }) {
  const dispatch = useDispatch();
  const form = useSelector((state) => state.crm.form);
  const data = useSelector((state) => state.crm.data);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [recording, setRecording] = useState(false);
  const [consent, setConsent] = useState(false);

  // Search filter states
  const [hcpSearch, setHcpSearch] = useState('');
  const [showHcpList, setShowHcpList] = useState(false);
  const [showMatList, setShowMatList] = useState(false);
  const [sampleQty, setSampleQty] = useState(1);
  const [showSampleList, setShowSampleList] = useState(false);

  // Refs for outside-click detection
  const hcpRef = useRef(null);
  const matRef = useRef(null);
  const sampleRef = useRef(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (hcpRef.current && !hcpRef.current.contains(e.target)) {
        setShowHcpList(false);
      }
      if (matRef.current && !matRef.current.contains(e.target)) {
        setShowMatList(false);
      }
      if (sampleRef.current && !sampleRef.current.contains(e.target)) {
        setShowSampleList(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Sync search input with form.hcp_name
  useEffect(() => {
    setHcpSearch(form.hcp_name || '');
  }, [form.hcp_name]);

  const handleInputChange = (field, value) => {
    dispatch(setFormField({ field, value }));
  };

  const selectHCP = (hcp) => {
    dispatch(setFormFields({
      hcp_id: hcp.id,
      hcp_name: hcp.name,
      attendees: `${hcp.name}, Representative`
    }));
    setShowHcpList(false);
  };

  const addSharedMaterial = (materialName) => {
    const current = form.materials_shared ? form.materials_shared.split(',').map(m => m.trim()) : [];
    if (!current.includes(materialName)) {
      const updated = [...current, materialName].filter(Boolean).join(', ');
      handleInputChange('materials_shared', updated);
    }
    setShowMatList(false);
  };

  const removeSharedMaterial = (materialName) => {
    const current = form.materials_shared ? form.materials_shared.split(',').map(m => m.trim()) : [];
    const updated = current.filter(m => m !== materialName).join(', ');
    handleInputChange('materials_shared', updated);
  };

  const addSample = (sampleName) => {
    const current = form.samples_distributed ? form.samples_distributed.split(',').map(s => s.trim()) : [];
    // Remove existing entry for same sample if any
    const cleanCurrent = current.filter(s => !s.startsWith(sampleName));
    const updated = [...cleanCurrent, `${sampleName}: ${sampleQty}`].filter(Boolean).join(', ');
    handleInputChange('samples_distributed', updated);
    setShowSampleList(false);
  };

  const removeSample = (sampleString) => {
    const current = form.samples_distributed ? form.samples_distributed.split(',').map(s => s.trim()) : [];
    const updated = current.filter(s => s !== sampleString).join(', ');
    handleInputChange('samples_distributed', updated);
  };

  const handleVoiceNote = () => {
    if (!consent) {
      alert("Please check consent box to summarize from voice notes.");
      return;
    }
    setRecording(true);
    setTimeout(() => {
      setRecording(false);
      // Demo voice note text (simulates a transcribed voice note)
      const voiceText = "Met Dr. Sarah Patel today at 2 PM, discussed efficacy of Oncoboost Phase III trials. She was extremely positive and requested clinical study materials. Distributed 5 samples of Oncoboost 10mg. Scheduled oncologist advisory board follow-up.";
      
      api.chat(voiceText)
        .then(data => {
          if (data.form_state) {
            dispatch(setFormFields(data.form_state));
            setSuccessMsg("Voice note summarized and auto-filled!");
            setTimeout(() => setSuccessMsg(''), 3000);
          }
        })
        .catch(err => {
          console.error(err);
          setErrorMsg("Failed to parse voice note.");
          setTimeout(() => setErrorMsg(''), 3000);
        });
    }, 2000);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.hcp_id) {
      setErrorMsg("Please select a registered HCP first.");
      setTimeout(() => setErrorMsg(''), 3000);
      return;
    }

    const payload = {
      hcp_id: Number(form.hcp_id),
      interaction_type: form.interaction_type,
      date: form.date,
      time: form.time,
      attendees: form.attendees,
      topics_discussed: form.topics_discussed,
      sentiment: form.sentiment,
      materials_shared: form.materials_shared,
      samples_distributed: form.samples_distributed,
      outcomes: form.outcomes,
      follow_up_actions: form.follow_up_actions,
      suggested_follow_ups: form.suggested_follow_ups
    };

    const isEdit = !!form.id;
    const savePromise = isEdit 
      ? api.updateInteraction(form.id, payload)
      : api.createInteraction(payload);

    savePromise
      .then(data => {
        if (data.status === 'success') {
          setSuccessMsg(isEdit ? "Interaction updated successfully!" : "Interaction logged successfully!");
          dispatch(resetForm());
          setHcpSearch('');
          onLoadInteractions();
          // Reload inventory counts
          api.getSamples().then(samples => dispatch(setDataList({ key: 'samples', list: samples })));
          setTimeout(() => setSuccessMsg(''), 3000);
        } else {
          setErrorMsg(data.message || "Error logging interaction.");
          setTimeout(() => setErrorMsg(''), 3000);
        }
      })
      .catch(err => {
        console.error(err);
        setErrorMsg("Failed to log interaction.");
        setTimeout(() => setErrorMsg(''), 3000);
      });
  };

  const triggerSuggestedFollowup = (suggText) => {
    if (!form.hcp_id) {
      alert("Please select an HCP first to schedule a follow-up.");
      return;
    }
    const desc = suggText.replace('+', '').trim();
    
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 14);
    const dateStr = targetDate.toISOString().split('T')[0];

    api.createTask({
      hcp_id: Number(form.hcp_id),
      description: desc,
      due_date: dateStr
    })
      .then(data => {
        if (data.status === 'success') {
          setSuccessMsg(`Task scheduled: ${desc}`);
          setTimeout(() => setSuccessMsg(''), 3000);
          // Refresh tasks
          api.getTasks().then(tasks => dispatch(setDataList({ key: 'tasks', list: tasks })));
        }
      })
      .catch(err => console.error(err));
  };

  // Filtered HCP list
  const filteredHcps = data.hcps.filter(h => 
    h.name.toLowerCase().includes(hcpSearch.toLowerCase())
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm text-slate-100 flex flex-col space-y-5 h-full overflow-y-auto"
    >
      <div className="flex justify-between items-center pb-2 border-b border-slate-800">
        <h2 className="text-lg font-semibold flex items-center space-x-2">
          <FileText className="w-5 h-5 text-emerald-400" />
          <span>{form.id ? 'Edit Logged Interaction' : 'Structured Interaction Form'}</span>
        </h2>
        {form.id && (
          <button 
            type="button" 
            onClick={() => { dispatch(resetForm()); setHcpSearch(''); }} 
            className="flex items-center space-x-1 text-xs text-amber-400 border border-amber-500/30 px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 transition"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Cancel Edit</span>
          </button>
        )}
      </div>

      {/* Success/Error Toasts */}
      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm px-4 py-2.5 rounded-xl flex items-center space-x-2">
          <Check className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm px-4 py-2.5 rounded-xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Form Fields Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* HCP Search Select */}
        <div className="relative" ref={hcpRef}>
          <label className="block text-xs font-semibold text-slate-300 mb-1">HCP Name</label>
          <div className="relative">
            <input
              type="text"
              placeholder="Search or select HCP..."
              value={hcpSearch}
              onFocus={() => setShowHcpList(true)}
              onChange={(e) => {
                setHcpSearch(e.target.value);
                handleInputChange('hcp_name', e.target.value);
                setShowHcpList(true);
              }}
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
            />
            <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
          {showHcpList && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-2xl max-h-48 overflow-y-auto z-20">
              {filteredHcps.map(h => (
                <div
                  key={h.id}
                  onMouseDown={() => selectHCP(h)}
                  className="px-4 py-2 hover:bg-slate-900 cursor-pointer text-sm text-slate-300 border-b border-slate-900 last:border-0"
                >
                  <div className="font-semibold text-slate-200">{h.name}</div>
                  <div className="text-xs text-slate-400">{h.specialty} • {h.hospital}</div>
                </div>
              ))}
              {filteredHcps.length === 0 && (
                <div className="px-4 py-2 text-xs text-slate-500 text-center">No registered HCPs found.</div>
              )}
            </div>
          )}
        </div>

        {/* Interaction Type */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Interaction Type</label>
          <select
            value={form.interaction_type}
            onChange={(e) => handleInputChange('interaction_type', e.target.value)}
            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none cursor-pointer"
          >
            <option value="Meeting">Meeting</option>
            <option value="Call">Call</option>
            <option value="Email">Email</option>
            <option value="Lunch/Dinner">Lunch/Dinner</option>
          </select>
        </div>

        {/* Date */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Date</label>
          <div className="relative">
            <input
              type="date"
              value={form.date}
              onChange={(e) => handleInputChange('date', e.target.value)}
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
            />
            <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* Time */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Time</label>
          <div className="relative">
            <input
              type="time"
              value={form.time}
              onChange={(e) => handleInputChange('time', e.target.value)}
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
            />
            <Clock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Attendees */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Attendees</label>
        <div className="relative">
          <input
            type="text"
            placeholder="Enter names or search..."
            value={form.attendees}
            onChange={(e) => handleInputChange('attendees', e.target.value)}
            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
          />
          <Users className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Topics Discussed */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Topics Discussed</label>
        <textarea
          rows={3}
          placeholder="Enter key discussion points..."
          value={form.topics_discussed}
          onChange={(e) => handleInputChange('topics_discussed', e.target.value)}
          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
        />
      </div>

      {/* Summarize from Voice Note Section */}
      <div className="border border-slate-800/80 rounded-xl p-3 bg-slate-950/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="voice-consent"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
            />
            <label htmlFor="voice-consent" className="text-xs text-slate-400 cursor-pointer select-none">
              Summarize from Voice Note (Demo — requires consent)
            </label>
          </div>
          <button
            type="button"
            onClick={handleVoiceNote}
            disabled={recording}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              recording 
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' 
                : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{recording ? 'Processing...' : 'Start Voice Note'}</span>
          </button>
        </div>
      </div>

      {/* Materials and Samples Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Materials Shared */}
        <div ref={matRef} className="relative">
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">Materials Shared</label>
          <button
            type="button"
            onClick={() => setShowMatList(!showMatList)}
            className="w-full text-left bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2 text-sm text-slate-400 hover:bg-slate-900 transition flex items-center justify-between"
          >
            <span>Search/Add Materials</span>
            <BookOpen className="w-4 h-4 text-slate-500" />
          </button>

          {showMatList && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-2xl z-20">
              {data.materials.map(m => (
                <div
                  key={m.id}
                  onMouseDown={() => addSharedMaterial(m.name)}
                  className="px-4 py-2.5 hover:bg-slate-900 cursor-pointer text-xs text-slate-300 border-b border-slate-900 last:border-0"
                >
                  <div className="font-semibold text-slate-200">{m.name}</div>
                  <div className="text-slate-400">{m.category}</div>
                </div>
              ))}
            </div>
          )}

          {/* Badge Display */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {form.materials_shared && form.materials_shared.split(',').map(m => m.trim()).filter(Boolean).map(m => (
              <span key={m} className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span>{m}</span>
                <button type="button" onMouseDown={() => removeSharedMaterial(m)} className="hover:text-emerald-200 ml-1">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Samples Distributed */}
        <div ref={sampleRef} className="relative">
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">Samples Distributed</label>
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={() => setShowSampleList(!showSampleList)}
              className="flex-1 text-left bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2 text-sm text-slate-400 hover:bg-slate-900 transition flex items-center justify-between"
            >
              <span>Add Sample</span>
              <Gift className="w-4 h-4 text-slate-500" />
            </button>

            <input
              type="number"
              min={1}
              max={100}
              value={sampleQty}
              onChange={(e) => setSampleQty(Number(e.target.value))}
              className="w-16 bg-slate-950/60 border border-slate-800 rounded-xl text-center text-sm text-slate-200 focus:border-emerald-500 outline-none"
              title="Quantity"
            />
          </div>

          {/* Samples dropdown — parent has position:relative from ref div */}
          {showSampleList && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-2xl z-20">
              {data.samples.map(s => (
                <div
                  key={s.id}
                  onMouseDown={() => addSample(s.name)}
                  className="px-4 py-2.5 hover:bg-slate-900 cursor-pointer text-xs text-slate-300 border-b border-slate-900 last:border-0 flex justify-between items-center"
                >
                  <span className="font-semibold text-slate-200">{s.name}</span>
                  <span className="text-slate-400 bg-slate-900 px-1.5 py-0.5 rounded">Inv: {s.inventory}</span>
                </div>
              ))}
            </div>
          )}

          {/* Badge Display */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {form.samples_distributed && form.samples_distributed.split(',').map(s => s.trim()).filter(Boolean).map(s => (
              <span key={s} className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <span>{s}</span>
                <button type="button" onMouseDown={() => removeSample(s)} className="hover:text-amber-200 ml-1">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Observed/Inferred HCP Sentiment */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">Observed/Inferred HCP Sentiment</label>
        <div className="flex space-x-3">
          {['Positive', 'Neutral', 'Negative'].map(sent => (
            <button
              key={sent}
              type="button"
              onClick={() => handleInputChange('sentiment', sent)}
              className={`flex-1 py-2 px-3 rounded-xl border text-sm font-medium transition duration-200 ${
                form.sentiment === sent
                  ? sent === 'Positive'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-lg shadow-emerald-500/10'
                    : sent === 'Negative'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-lg shadow-rose-500/10'
                    : 'bg-amber-500/20 border-amber-500 text-amber-400 shadow-lg shadow-amber-500/10'
                  : 'bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-400'
              }`}
            >
              {sent}
            </button>
          ))}
        </div>
      </div>

      {/* Outcomes */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Outcomes</label>
        <textarea
          rows={2}
          placeholder="Key outcomes or agreements..."
          value={form.outcomes}
          onChange={(e) => handleInputChange('outcomes', e.target.value)}
          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
        />
      </div>

      {/* Follow-up Actions */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Follow-up Actions</label>
        <textarea
          rows={2}
          placeholder="Enter next steps or tasks..."
          value={form.follow_up_actions}
          onChange={(e) => handleInputChange('follow_up_actions', e.target.value)}
          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
        />
      </div>

      {/* AI Suggested Follow-ups */}
      {form.suggested_follow_ups && (
        <div className="border border-emerald-500/20 bg-emerald-500/5 rounded-xl p-4">
          <div className="flex items-center space-x-1.5 text-emerald-400 mb-2 font-semibold text-xs uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Suggested Follow-ups (Click to schedule)</span>
          </div>
          <div className="flex flex-col space-y-2">
            {form.suggested_follow_ups.split(',').map(s => s.trim()).filter(Boolean).map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => triggerSuggestedFollowup(s)}
                className="text-left text-xs text-emerald-300 hover:text-emerald-100 font-medium py-1 px-2 rounded hover:bg-emerald-500/10 border border-emerald-500/10 transition"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Submit Button */}
      <button
        type="submit"
        className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/20 transition-all duration-200 text-sm mt-2"
      >
        {form.id ? 'Save Changes' : 'Log Interaction'}
      </button>
    </form>
  );
}
