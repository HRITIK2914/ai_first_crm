import React, { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { setDataList } from './store';
import { api, backendReady } from './api';
import Header from './components/Header';
import LogInteractionForm from './components/LogInteractionForm';
import ChatInterface from './components/ChatInterface';
import InteractionHistory from './components/InteractionHistory';
import { Gift, CalendarCheck, User } from 'lucide-react';

export default function App() {
  const dispatch = useDispatch();
  const data = useSelector((state) => state.crm.data);

  const loadData = React.useCallback(() => {
    // 1. Fetch HCPs
    api.getHCPs()
      .then((hcps) => dispatch(setDataList({ key: 'hcps', list: hcps })))
      .catch((err) => console.error('Error fetching HCPs:', err));

    // 2. Fetch Materials
    api.getMaterials()
      .then((materials) => dispatch(setDataList({ key: 'materials', list: materials })))
      .catch((err) => console.error('Error fetching Materials:', err));

    // 3. Fetch Samples
    api.getSamples()
      .then((samples) => dispatch(setDataList({ key: 'samples', list: samples })))
      .catch((err) => console.error('Error fetching Samples:', err));

    // 4. Fetch Interactions
    api.getInteractions()
      .then((interactions) => dispatch(setDataList({ key: 'interactions', list: interactions })))
      .catch((err) => console.error('Error fetching Interactions:', err));

    // 5. Fetch Tasks
    api.getTasks()
      .then((tasks) => dispatch(setDataList({ key: 'tasks', list: tasks })))
      .catch((err) => console.error('Error fetching Tasks:', err));
  }, [dispatch]);

  useEffect(() => {
    // Wait for backend reachability check before loading data
    backendReady.then(() => loadData());
  }, [loadData]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Background radial overlay - fixed so it covers viewport without causing layout issues */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950 opacity-80 pointer-events-none z-0" />

      {/* Header component */}
      <Header />

      {/* Dashboard Main Grid Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 z-10 flex flex-col space-y-6">
        
        {/* Top Info Widgets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Seeded HCPs Widget */}
          <div className="bg-slate-900/35 border border-slate-900 rounded-2xl p-4 flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 flex items-center justify-center border border-sky-500/20 text-sky-400">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-300">Registered HCPs</h3>
              <p className="text-2xl font-bold text-white">{data.hcps.length}</p>
            </div>
          </div>

          {/* Sample Inventory Level Widget */}
          <div className="bg-slate-900/35 border border-slate-900 rounded-2xl p-4 flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20 text-amber-400">
              <Gift className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-300">Sample Stocks</h3>
              <p className="text-xs text-slate-400">
                {data.samples.map(s => `${s.name.split(' ')[0]}: ${s.inventory}`).join(' | ')}
              </p>
            </div>
          </div>

          {/* Scheduled Follow-ups Widget */}
          <div className="bg-slate-900/35 border border-slate-900 rounded-2xl p-4 flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 text-emerald-400">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-300">Active Tasks</h3>
              <p className="text-2xl font-bold text-white">
                {data.tasks.filter(t => t.status === 'Pending').length} Pending
              </p>
            </div>
          </div>
        </div>

        {/* Form and Chat splits */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Left Side: Structured Form */}
          <div className="flex flex-col">
            <LogInteractionForm onLoadInteractions={loadData} />
          </div>

          {/* Right Side: Conversational Chat */}
          <div className="flex flex-col">
            <ChatInterface />
          </div>
        </div>

        {/* Bottom Section: Past Interactions list */}
        <InteractionHistory 
          interactions={data.interactions} 
          onLoadInteractions={loadData} 
        />
      </main>
    </div>
  );
}
