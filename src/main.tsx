/* Main entry point for the application - renders the root React component */
// main.css (Tailwind) precisa vir ANTES de messenger.css: o Tailwind também
// declara --accent/--muted/--radius no :root e, carregado por último,
// sobrescrevia o tema do Messenger e deixava os botões brancos no branco.
import './main.css'
import './messenger.css'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(<App />)
