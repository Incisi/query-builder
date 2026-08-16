import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { SchemaProvider } from './contexts/SchemaContext';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SchemaProvider>
          <App />
        </SchemaProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
