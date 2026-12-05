import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/global.css';
import { useStore } from './store.js';

// Dev-only handle for inspecting state from the browser console.
if (import.meta.env.DEV) window.__iwcStore = useStore;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
