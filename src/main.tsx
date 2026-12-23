import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/outfit/wght.css';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initStore } from './store/store';

initStore();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
