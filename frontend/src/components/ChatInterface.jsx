import React, { useState, useRef, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { addChatMessage, setChatLoading, setFormFields } from '../store';
import { api } from '../api';
import { Send, Sparkles, User, Cpu, ChevronRight, HelpCircle } from 'lucide-react';

export default function ChatInterface() {
  const dispatch = useDispatch();
  const chat = useSelector((state) => state.crm.chat);
  const [inputText, setInputText] = useState('');
  const chatEndRef = useRef(null);

  const suggestedPrompts = [
    "Log meeting with Dr. Sarah Patel today at 2 PM. We discussed Oncoboost Phase III. She was positive, requested Oncoboost PDF, and I gave 3 samples of Oncoboost 10mg. Outcomes: agreed to oncologist board invite next month.",
    "Log a call with Dr. John Smith yesterday. Sentiment was neutral, discussed Cardioshield and shared the Cardioshield Brochure.",
    "Search for Dr. Robert Chen's profile details."
  ];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.messages]);

  const handleSend = (textToSend) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    // Add user message to state
    dispatch(addChatMessage({ role: 'user', content: text }));
    if (!textToSend) setInputText('');
    
    // Set loading
    dispatch(setChatLoading(true));

    // Construct history for agent context
    const history = chat.messages.map(m => ({ role: m.role, content: m.content }));

    api.chat(text, history)
      .then(data => {
        dispatch(setChatLoading(false));
        // Add assistant message
        dispatch(addChatMessage({
          role: 'assistant',
          content: data.reply,
          tools_called: data.tools_called || []
        }));

        // If form state was returned, sync with Redux form fields
        if (data.form_state) {
          dispatch(setFormFields(data.form_state));
        }
      })
      .catch(err => {
        console.error(err);
        dispatch(setChatLoading(false));
        dispatch(addChatMessage({
          role: 'assistant',
          content: "Sorry, I encountered an error running the LangGraph agent workflow. Please verify that the backend server is running on http://localhost:8000.",
          tools_called: []
        }));
      });
  };

  return (
    <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm text-slate-100 flex flex-col h-full">
      <div className="flex items-center space-x-2 pb-2 border-b border-slate-800 mb-4">
        <Sparkles className="w-5 h-5 text-emerald-400 animate-pulse" />
        <h2 className="text-lg font-semibold">Conversational AI Logging</h2>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-1 min-h-[300px] max-h-[500px]">
        {chat.messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`flex space-x-2.5 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : 'flex-row'}`}>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center border flex-shrink-0 ${
                msg.role === 'user' 
                  ? 'bg-slate-800 border-slate-700 text-slate-300' 
                  : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              }`}>
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Cpu className="w-4 h-4" />}
              </div>

              <div>
                <div className={`p-3.5 rounded-2xl text-sm ${
                  msg.role === 'user'
                    ? 'bg-slate-800 text-slate-100 rounded-tr-none'
                    : 'bg-slate-950/60 text-slate-300 border border-slate-800 rounded-tl-none'
                }`}>
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>

                  {/* Tools Log */}
                  {msg.tools_called && msg.tools_called.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800 flex flex-wrap gap-1.5 items-center">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Tools Invoked:</span>
                      {msg.tools_called.map((tool, tIdx) => (
                        <span key={tIdx} className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded">
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
        {chat.loading && (
          <div className="flex justify-start">
            <div className="flex space-x-2.5 items-center bg-slate-950/40 border border-slate-800 p-3.5 rounded-2xl text-sm text-slate-400">
              <div className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              <span className="text-xs ml-1 font-medium">LangGraph Agent executing node...</span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Suggested prompts list */}
      <div className="mb-4">
        <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center space-x-1">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Quick Prompts (Click to run):</span>
        </div>
        <div className="flex flex-col space-y-1.5">
          {suggestedPrompts.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(p)}
              className="text-left text-xs bg-slate-950/40 hover:bg-slate-900 border border-slate-800/80 p-2 rounded-xl text-slate-400 hover:text-slate-200 transition duration-150 flex items-start space-x-1"
            >
              <ChevronRight className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-emerald-500" />
              <span className="truncate">{p}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Message Input Area */}
      <div className="relative">
        <textarea
          rows={2}
          placeholder="Describe interaction..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-4 pr-12 py-3 text-sm text-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
        />
        <button
          onClick={() => handleSend()}
          className="absolute right-3.5 bottom-4 p-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 transition duration-150"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
