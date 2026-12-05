import { useEffect, useMemo, useRef, useState } from 'react';
import { boutiqueById, boutiques, FEATURED_ROUTE, REGIONS, ROOM_FOR, roomUrl, useStore } from '../store.js';

const fold = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const index = boutiques.map((b) => ({
  b,
  hay: fold([b.name, b.label, b.city, b.cityDisplay, b.country, b.countryCode, b.address].join(' ')),
}));

const categoryLabel = (c) => (c === 'flagship-boutique' ? 'FLAGSHIP' : c === 'manufacture' ? 'MANUFACTURE' : 'BOUTIQUE');

// The six flagships, each with a room of its own: choose one to fly there,
// or step straight into its room.
function FlagshipList({ selectedId, onSelect }) {
  return (
    <>
      <p className="search__meta label">EACH ONE HAS A ROOM WHERE YOU CAN LEAVE A MESSAGE</p>
      <ul className="search__results">
        {FEATURED_ROUTE.map((id) => {
          const b = boutiqueById[id];
          return (
            <li key={id} className="flagship">
              <button className={`result result--flagship ${selectedId === id ? 'is-selected' : ''}`} onClick={() => onSelect(id)}>
                <span className="result__city">{b.cityDisplay}</span>
                <span className="result__name">{b.label}</span>
                <span className="result__meta">{b.country.toUpperCase()}</span>
              </button>
              <a className="flagship__enter" href={roomUrl(id)} aria-label={`Enter the ${b.cityDisplay} room`}>
                ENTER
                <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
                  <path d="M0 5h11M7 1l4 4-4 4" fill="none" stroke="currentColor" />
                </svg>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function BoutiqueSearch() {
  const open = useStore((s) => s.searchOpen);
  const flagships = useStore((s) => s.searchView === 'flagships');
  const region = useStore((s) => s.region);
  const selectedId = useStore((s) => s.selectedId);
  const [query, setQuery] = useState('');
  const input = useRef();

  useEffect(() => {
    if (open && !flagships) setTimeout(() => input.current?.focus({ preventScroll: true }), 250);
  }, [open, flagships]);

  const counts = useMemo(() => {
    const c = { ALL: boutiques.length };
    boutiques.forEach((b) => (c[b.region] = (c[b.region] || 0) + 1));
    return c;
  }, []);

  const results = useMemo(() => {
    const terms = fold(query).split(/\s+/).filter(Boolean);
    return index
      .filter(({ b, hay }) => (region === 'ALL' || b.region === region) && terms.every((t) => hay.includes(t)))
      .map(({ b }) => b)
      .sort((a, z) => a.country.localeCompare(z.country) || a.cityDisplay.localeCompare(z.cityDisplay) || a.label.localeCompare(z.label));
  }, [query, region]);

  const { setRegion, select, setSearchOpen } = useStore.getState();

  return (
    <aside className={`search ${open ? 'is-open' : ''}`} aria-label="Find a boutique" aria-hidden={!open} inert={open ? undefined : ''}>
      <div className="search__head">
        <p className="label">{flagships ? `FLAGSHIPS · ${FEATURED_ROUTE.length}` : `GLOBAL BOUTIQUES · ${boutiques.length}`}</p>
        <button className="icon-btn" onClick={() => setSearchOpen(false)} aria-label="Close boutique search">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
      </div>
      {flagships ? (
        <FlagshipList selectedId={selectedId} onSelect={select} />
      ) : (
        <>
          <label className="search__field">
            <span className="sr-only">Search by country, city or boutique</span>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <circle cx="6" cy="6" r="4.8" fill="none" stroke="currentColor" />
              <path d="M9.5 9.5L13 13" stroke="currentColor" />
            </svg>
            <input
              ref={input}
              type="search"
              value={query}
              placeholder="COUNTRY, CITY OR BOUTIQUE"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) select(results[0].id);
              }}
              autoComplete="off"
              spellCheck="false"
            />
          </label>
          <div className="search__regions" role="group" aria-label="Filter by region">
            {REGIONS.map((r) => (
              <button key={r} className={`chip ${region === r ? 'is-active' : ''}`} onClick={() => setRegion(r)} aria-pressed={region === r}>
                {r}
                <span className="chip__count">{counts[r]}</span>
              </button>
            ))}
          </div>
          <p className="search__meta label">
            {results.length} {results.length === 1 ? 'RESULT' : 'RESULTS'}
          </p>
          <ul className="search__results">
            {results.map((b) => (
              <li key={b.id}>
                <button className={`result ${ROOM_FOR[b.id] ? 'result--flagship' : ''} ${selectedId === b.id ? 'is-selected' : ''}`} onClick={() => select(b.id)}>
                  <span className="result__city">{b.cityDisplay}</span>
                  <span className="result__name">{b.label}</span>
                  <span className="result__meta">
                    {b.country.toUpperCase()} · {categoryLabel(b.category)}
                  </span>
                </button>
              </li>
            ))}
            {!results.length && <li className="search__empty">No verified IWC boutique matches “{query}”.</li>}
          </ul>
        </>
      )}
    </aside>
  );
}
