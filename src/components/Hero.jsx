import { isFreeFlight, useStore } from '../store.js';

export default function Hero() {
  const mode = useStore((s) => s.mode);
  const selectedId = useStore((s) => s.selectedId);
  const searchOpen = useStore((s) => s.searchOpen);
  const hidden = isFreeFlight(mode) || searchOpen;

  return (
    <section className={`hero ${hidden ? 'is-hidden' : ''} ${selectedId ? 'is-quiet' : ''}`} aria-labelledby="hero-title">
      <p className="hero__kicker reveal reveal--2">IWC SCHAFFHAUSEN</p>
      <h1 id="hero-title" className="hero__title reveal reveal--3">
        WHY NOT.
      </h1>
      <p className="hero__line reveal reveal--4">THE WORLD IS YOURS TO EXPLORE.</p>
      <p className="hero__sub reveal reveal--5">DISCOVER IWC AROUND THE WORLD.</p>
      <button className="btn btn--primary reveal reveal--6" onClick={() => useStore.getState().setSearchOpen(true)}>
        <span>EXPLORE THE WORLD</span>
        <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden="true">
          <path d="M0 4h16M13 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1" />
        </svg>
      </button>
    </section>
  );
}
