import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@toss/tds-mobile'
import './index.css'
import App from './App.jsx'
import { prepareDemo } from './demo/scenarios.js'
if (import.meta.env.VITE_WEB_DEMO === '1') {
  const params = new URLSearchParams(location.search);
  prepareDemo(localStorage, params.get('scenario'), params.has('reset'));
  if (params.has('reset')) { params.delete('reset'); history.replaceState(null, '', '?' + params); }
}

import { paidEntry } from './paidEntry.js';
import { logImpression } from './utils/analytics.js';
const campaign = paidEntry(location.href);
if (campaign) logImpression(campaign);

const inviteCode = new URLSearchParams(location.search).get('ref');
if (inviteCode && /^[a-z0-9]{8}$/i.test(inviteCode)) sessionStorage.setItem('love_alarm_invite_code', inviteCode.toUpperCase());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
