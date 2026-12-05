import { useStore } from '../store.js';

export default function Navigation() {
  const searchOpen = useStore((s) => s.searchOpen);
  const searchView = useStore((s) => s.searchView);
  const flagships = searchOpen && searchView === 'flagships';
  const mode = useStore((s) => s.mode);
  const { reset, setSearchOpen } = useStore.getState();

  return (
    <header className="nav reveal reveal--1">
      <button className="nav__brand" onClick={reset} aria-label="IWC Schaffhausen — back to the home view">
        <img src={`${import.meta.env.BASE_URL}images/iwc-logo.webp`} alt="IWC Schaffhausen" width="88" height="39" />
      </button>
      <nav className="nav__links" aria-label="Primary">
        <button className={`nav__explore ${mode === 'explore' && !searchOpen ? 'is-active' : ''}`} onClick={reset}>
          EXPLORE
        </button>
        <button className={searchOpen && !flagships ? 'is-active' : ''} onClick={() => setSearchOpen(!searchOpen || flagships)} aria-expanded={searchOpen && !flagships}>
          BOUTIQUES
        </button>
        <button className={`nav__flagships ${flagships ? 'is-active' : ''}`} onClick={() => setSearchOpen(!flagships, 'flagships')} aria-expanded={flagships}>
          FLAGSHIPS
        </button>
      </nav>
    </header>
  );
}
