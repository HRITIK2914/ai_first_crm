import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { setFormFields } from '../store';
import { api } from '../api';
import { Edit2, FileText, Calendar, Clock, Trash2, AlertTriangle } from 'lucide-react';

export default function InteractionHistory({ interactions, onLoadInteractions }) {
  const dispatch = useDispatch();
  const [deletingId, setDeletingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const handleEdit = (item) => {
    dispatch(setFormFields({
      id: item.id,
      hcp_id: item.hcp_id,
      hcp_name: item.hcp_name,
      interaction_type: item.interaction_type,
      date: item.date,
      time: item.time,
      attendees: item.attendees,
      topics_discussed: item.topics_discussed,
      materials_shared: item.materials_shared,
      samples_distributed: item.samples_distributed,
      sentiment: item.sentiment,
      outcomes: item.outcomes,
      follow_up_actions: item.follow_up_actions,
      suggested_follow_ups: item.suggested_follow_ups
    }));
    // Scroll to top of page so form is visible
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteClick = (id) => {
    setConfirmId(id);
  };

  const handleDeleteConfirm = (id) => {
    setDeletingId(id);
    api.deleteInteraction(id)
      .then((res) => {
        if (res.status === 'success') {
          onLoadInteractions();
        }
      })
      .catch((err) => console.error('Delete failed:', err))
      .finally(() => {
        setDeletingId(null);
        setConfirmId(null);
      });
  };

  const getSentimentBadge = (sentiment) => {
    if (sentiment === 'Positive') return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    if (sentiment === 'Negative') return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
    return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
  };

  return (
    <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm text-slate-100">
      <div className="flex items-center space-x-2 pb-3 border-b border-slate-800 mb-4">
        <FileText className="w-5 h-5 text-emerald-400" />
        <h2 className="text-lg font-semibold">Interaction History Log</h2>
        <span className="ml-auto text-xs text-slate-500">{interactions.length} record{interactions.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[400px] overflow-y-auto pr-1">
        {interactions.map((item) => (
          <div
            key={item.id}
            className="bg-slate-950/60 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition duration-200 flex flex-col justify-between"
          >
            {/* Confirm Delete Overlay */}
            {confirmId === item.id && (
              <div className="absolute inset-0 bg-slate-950/90 rounded-xl flex flex-col items-center justify-center z-10 p-4 gap-3">
                <AlertTriangle className="w-8 h-8 text-rose-400" />
                <p className="text-sm text-slate-300 text-center font-medium">Delete this interaction record?</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmId(null)}
                    className="px-3 py-1.5 text-xs bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleDeleteConfirm(item.id)}
                    disabled={deletingId === item.id}
                    className="px-3 py-1.5 text-xs bg-rose-500 hover:bg-rose-600 text-white rounded-lg transition disabled:opacity-50"
                  >
                    {deletingId === item.id ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}

            <div className="relative">
              <div>
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-slate-200">{item.hcp_name}</h3>
                    <p className="text-xs text-slate-400">{item.specialty || 'General Practitioner'}</p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getSentimentBadge(item.sentiment)}`}>
                    {item.sentiment}
                  </span>
                </div>

                <div className="flex space-x-3 text-xs text-slate-400 mb-3">
                  <span className="flex items-center space-x-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    <span>{item.date}</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{item.time}</span>
                  </span>
                  <span className="bg-slate-800/60 text-slate-300 px-1.5 py-0.5 rounded">
                    {item.interaction_type}
                  </span>
                </div>

                <div className="space-y-2 mb-4">
                  {item.topics_discussed && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Topics:</span>
                      <p className="text-xs text-slate-300 line-clamp-2">{item.topics_discussed}</p>
                    </div>
                  )}
                  {item.materials_shared && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Materials:</span>
                      <p className="text-xs text-slate-400">{item.materials_shared}</p>
                    </div>
                  )}
                  {item.samples_distributed && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Samples:</span>
                      <p className="text-xs text-amber-400/90">{item.samples_distributed}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-900 flex justify-end space-x-2">
                <button
                  onClick={() => handleDeleteClick(item.id)}
                  title="Delete interaction"
                  className="flex items-center space-x-1 px-3 py-1.5 rounded bg-rose-500/5 hover:bg-rose-500/15 border border-rose-500/20 hover:border-rose-500/40 text-xs font-medium text-rose-400 transition duration-150"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
                <button
                  onClick={() => handleEdit(item)}
                  className="flex items-center space-x-1 px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-300 transition duration-150"
                >
                  <Edit2 className="w-3 h-3 text-emerald-400" />
                  <span>Edit Record</span>
                </button>
              </div>
            </div>
          </div>
        ))}

        {interactions.length === 0 && (
          <div className="col-span-full py-12 text-center text-sm text-slate-500">
            No interactions logged yet. Use the form or chat above to log one.
          </div>
        )}
      </div>
    </div>
  );
}
