import './styles/style.css';
import { supabase } from './lib/data/supabaseClient.js';
import { landingPage } from './ui/screens/landing.js';
import { authScreen } from './ui/screens/auth.js';
import { appScreen } from './ui/screens/app.js';

const app = document.getElementById('app');
let view = 'landing'; // 'landing' | 'auth' | 'app'

function render(session) {
  app.innerHTML = '';
  if (session) {
    view = 'app';
    const isGuest = session.user.is_anonymous === true;
    app.appendChild(appScreen(session.user, {
      isGuest,
      onSignOut: () => supabase.auth.signOut(),
      onUpgrade: () => supabase.auth.signOut(),
    }));
    return;
  }
  if (view === 'auth') {
    app.appendChild(authScreen());
  } else {
    app.appendChild(landingPage({ onLaunch: () => { view = 'auth'; render(null); } }));
  }
}

supabase.auth.getSession().then(({ data }) => render(data.session));

supabase.auth.onAuthStateChange((_event, session) => {
  if (!session) view = 'landing';
  render(session);
});
