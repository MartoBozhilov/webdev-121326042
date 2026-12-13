import { useEffect, useState } from 'react';
import { api } from './api.js';
import { ErrorMessage, Loading } from './components.jsx';
import { Link, navigate, useLocation } from './router.jsx';
import { LabDetail } from './screens/LabDetail.jsx';
import { Labs } from './screens/Labs.jsx';
import { ManageLabs } from './screens/ManageLabs.jsx';
import { MyBookings } from './screens/MyBookings.jsx';
import { Profile } from './screens/Profile.jsx';
import { SignIn } from './screens/SignIn.jsx';

const TITLES = { '/': 'Labs', '/bookings': 'My bookings', '/manage': 'Manage labs', '/profile': 'Profile', '/signin': 'Sign in' };

export function App() {
  const location = useLocation();
  const [session, setSession] = useState({ status: 'loading' });

  const refresh = () => api('GET', '/auth/me').then(
    (data) => setSession({ status: 'ready', user: data.user, googleEnabled: data.googleEnabled }),
    (error) => setSession({ status: 'error', error: error.message }),
  );
  useEffect(() => { refresh(); }, []);

  const labMatch = /^\/labs\/(\d+)$/.exec(location.path);
  useEffect(() => {
    document.title = `${labMatch ? 'Lab' : TITLES[location.path] ?? 'Not found'} · Lab Booking`;
    document.getElementById('main')?.focus();
  }, [location.path]);

  if (session.status === 'loading') return <main><Loading label="Starting up… a free server may need a few seconds to wake." /></main>;
  if (session.status === 'error') return <main><ErrorMessage message={session.error} onRetry={refresh} /></main>;

  const user = session.user;
  if (!user && location.path !== '/signin') {
    navigate('/signin');
    return null;
  }
  if (user && location.path === '/signin') {
    navigate('/');
    return null;
  }

  const signOut = async () => {
    await api('POST', '/auth/logout').catch(() => {});
    await refresh();
    navigate('/signin');
  };

  let screen;
  if (location.path === '/signin') screen = <SignIn googleEnabled={session.googleEnabled} search={location.search} onSignedIn={refresh} />;
  else if (location.path === '/') screen = <Labs />;
  else if (labMatch) screen = <LabDetail labId={Number(labMatch[1])} />;
  else if (location.path === '/bookings') screen = <MyBookings />;
  else if (location.path === '/profile') screen = <Profile user={user} />;
  else if (location.path === '/manage' && user.role === 'admin') screen = <ManageLabs />;
  else screen = <><h1>Page not found</h1><p>This page does not exist. <Link to="/">Go to the labs</Link>.</p></>;

  const current = (path) => (location.path === path ? 'page' : undefined);
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="header">
        <div className="header-inner">
          <Link to="/" className="brand">Lab Booking</Link>
          {user && (
            <nav className="nav" aria-label="Main">
              <Link to="/" aria-current={current('/')}>Labs</Link>
              <Link to="/bookings" aria-current={current('/bookings')}>My bookings</Link>
              {user.role === 'admin' && <Link to="/manage" aria-current={current('/manage')}>Manage labs</Link>}
              <Link to="/profile" aria-current={current('/profile')}>Profile</Link>
              <button type="button" className="btn-link" onClick={signOut}>Sign out</button>
            </nav>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}>{screen}</main>
    </>
  );
}
