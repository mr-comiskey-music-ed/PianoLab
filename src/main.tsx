// First: Smooth sound has to set up the sound engine before anything else touches it.
import './audio/smooth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { applyColorway, loadColorway } from './utils/colorway';

applyColorway(loadColorway(), false);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
