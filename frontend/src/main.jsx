import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import Background from './components/Background.jsx';
import ServerStatus from './components/ServerStatus.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Background />
        <App />
        <ServerStatus />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
