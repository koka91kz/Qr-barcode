import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initAppServiceWorker } from './utils/appUpdateService';
import { ErrorBoundary } from './components/ErrorBoundary';

initAppServiceWorker();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
