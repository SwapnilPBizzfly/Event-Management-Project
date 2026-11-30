import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/global.css';
import './styles/dashboard.css';
import './styles/participant-dashboard.css';
import './styles/notification-system.css';
import './styles/sidebar.css';
import './styles/components.css';
import './styles/home.css';
import './styles/homepage.css';
import './styles/theme.css';
import './styles/golden.css';
import './styles/profile-settings.css';
import './styles/event-details.css';
import './styles/event-image.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
