import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { setSettings } from '../store';
import { api } from '../api';
import { Settings, ShieldAlert, Cpu, CheckCircle } from 'lucide-react';

export default function Header() {
  const settings = useSelector((state) => state.crm.settings);
  const dispatch = useDispatch();
  const [showSettings, setShowSettings] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [saveStatus, setSaveStatus] = useState('');

  useEffect(() => {
    // Fetch settings using the API client
    api.getSettings()
      .then((data) => {
        dispatch(setSettings({
          groqApiKeySet: data.groq_api_key_set,
          isMockMode: !data.groq_api_key_set
        }));
      })
      .catch((err) => console.error('Error fetching settings:', err));
  }, [dispatch]);

  const handleSaveKey = () => {
    if (!keyInput.trim()) return;
    setSaveStatus('Saving...');
    api.saveSettings({ groq_api_key: keyInput })
      .then((data) => {
        if (data.status === 'success') {
          dispatch(setSettings({ groqApiKeySet: true, isMockMode: false }));
          setSaveStatus('Key saved successfully!');
          setTimeout(() => {
            setShowSettings(false);
            setSaveStatus('');
            setKeyInput('');
          }, 1500);
        } else {
          setSaveStatus('Error saving key.');
        }
      })
      .catch((err) => {
        console.error(err);
        setSaveStatus('Network error.');
      });
  };

  return (
    <header className="flex items-center justify-between px-6 py-4 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 text-white relative z-50">
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30 animate-pulse">
          <Cpu className="w-5 h-5 text-emerald-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
            Antigravity HCP CRM
          </h1>
          <p className="text-xs text-slate-400">AI-First Field Representative Log</p>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        {/* Status Badge */}
        <div className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
          settings.isMockMode 
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' 
            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
        }`}>
          {settings.isMockMode ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Mock NLP Mode</span>
            </>
          ) : (
            <>
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Groq LLM Active</span>
            </>
          )}
        </div>

        {/* Settings trigger */}
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition duration-200"
          title="CRM Settings"
        >
          <Settings className="w-4 h-4 text-slate-300" />
        </button>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h2 className="text-lg font-semibold text-white mb-2 flex items-center space-x-2">
              <Settings className="w-5 h-5 text-emerald-400" />
              <span>Groq LLM Configuration</span>
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              Enter your Groq API Key to enable the live LangGraph agent executing on <code>gemma2-9b-it</code>. If not set, mock NLP parsing is used.
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Groq API Key
                </label>
                <input
                  type="password"
                  placeholder="gsk_..."
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              {saveStatus && (
                <p className={`text-xs ${saveStatus.includes('success') ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {saveStatus}
                </p>
              )}

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  onClick={() => setShowSettings(false)}
                  className="px-4 py-2 text-sm bg-slate-800 text-slate-300 rounded-xl hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveKey}
                  className="px-4 py-2 text-sm bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-medium rounded-xl transition"
                >
                  Save Configuration
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
