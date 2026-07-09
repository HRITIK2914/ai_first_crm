import { configureStore, createSlice } from '@reduxjs/toolkit';

const initialFormState = {
  id: null, // For editing
  hcp_id: '',
  hcp_name: '',
  interaction_type: 'Meeting',
  date: new Date().toISOString().split('T')[0],
  time: new Date().toLocaleTimeString('en-US', { hour12: false }).substring(0, 5),
  attendees: '',
  topics_discussed: '',
  materials_shared: '',
  samples_distributed: '',
  sentiment: 'Neutral',
  outcomes: '',
  follow_up_actions: '',
  suggested_follow_ups: '',
};

const crmSlice = createSlice({
  name: 'crm',
  initialState: {
    form: initialFormState,
    chat: {
      messages: [
        {
          role: 'assistant',
          content: "Hi! I am your AI CRM Assistant. You can describe your interaction naturally, e.g., 'Met Dr. Sarah Patel today at 10 AM, discussed Oncoboost Phase III. She was positive, I shared a brochure and gave her 3 samples of Oncoboost 10mg. Outcomes: she wants a follow-up next week.' I will parse it and fill the form for you!",
          tools_called: [],
        }
      ],
      loading: false,
    },
    data: {
      hcps: [],
      materials: [],
      samples: [],
      interactions: [],
      tasks: [],
    },
    settings: {
      groqApiKeySet: false,
      isMockMode: true,
    }
  },
  reducers: {
    setFormField: (state, action) => {
      const { field, value } = action.payload;
      state.form[field] = value;
    },
    setFormFields: (state, action) => {
      state.form = { ...state.form, ...action.payload };
    },
    resetForm: (state) => {
      state.form = {
        ...initialFormState,
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-US', { hour12: false }).substring(0, 5),
      };
    },
    addChatMessage: (state, action) => {
      state.chat.messages.push(action.payload);
    },
    setChatLoading: (state, action) => {
      state.chat.loading = action.payload;
    },
    setDataList: (state, action) => {
      const { key, list } = action.payload;
      state.data[key] = list;
    },
    setSettings: (state, action) => {
      state.settings = { ...state.settings, ...action.payload };
    }
  }
});

export const {
  setFormField,
  setFormFields,
  resetForm,
  addChatMessage,
  setChatLoading,
  setDataList,
  setSettings
} = crmSlice.actions;

export const store = configureStore({
  reducer: {
    crm: crmSlice.reducer
  }
});
