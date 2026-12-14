import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initAppServiceWorker } from './utils/appUpdateService';

initAppServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
