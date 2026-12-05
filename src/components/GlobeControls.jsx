import { boutiqueById, boutiques, isFreeFlight, useStore } from '../store.js';
import { formatCoord } from '../utils/coordinates.js';
import { enterGameMode } from '../utils/device.js';

const cityOf = (id) => (id ? boutiqueById[id]?.cityDisplay.toUpperCase() : null);

function FlightReadout() {
  const flight = useStore((s) => s.flight);
  const paused = useStore((s) => s.flightPaused);
  const mode = useStore((s) => s.mode);
  if (flight.free && flight.lat !== undefined) {
    const status = mode === 'pilot' ? 'YOU HAVE CONTROL' : paused ? 'PAUSED' : 'FREE FLIGHT';
    return (
      <div className="readout" aria-live="off">
        <p className="label">FLIGHT {String(flight.leg).padStart(2, '0')} · {status}</p>
        <p className="readout__route">
          <span>{formatCoord(flight.lat, flight.lng).replace(/(\.\d\d)\d\d/g, '$1')}</span>
        </p>
        <div className="readout__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.min(1, flight.altitude / 0.14)})` }} />
        </div>
        <span className="sr-only">Flying freely, no destination</span>
      </div>
    );
  }
  const from = cityOf(flight.fromId);
  const to = cityOf(flight.toId);
  const pct = Math.round(flight.progress * 100);
  return (
    <div className="readout" aria-live="off">
      <p className="label">
        FLIGHT {String(flight.leg).padStart(2, '0')} · {paused ? 'PAUSED' : flight.holding ? 'HOLDING' : 'EN ROUTE'}
      </p>
      <p className="readout__route">
        {from ? <span>{from}</span> : <span className="muted">IN FLIGHT</span>}
        <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
          <path d="M0 4h20M17 1l3 3-3 3" fill="none" stroke="currentColor" />
        </svg>
        <span>{to}</span>
      </p>
      <div className="readout__bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${flight.progress})` }} />
      </div>
      <span className="sr-only">{pct}% of the leg flown</span>
    </div>
  );
}

export default function GlobeControls() {
  const mode = useStore((s) => s.mode);
  const paused = useStore((s) => s.flightPaused);
  const { follow, pilot, explore, togglePause, reset, setSearchOpen } = useStore.getState();
  const free = isFreeFlight(mode);

  return (
    <footer className="controls reveal reveal--7">
      <div className="controls__left">
        <button className="controls__stat" onClick={() => setSearchOpen(true)}>
          <span className="label">GLOBAL BOUTIQUES</span>
          <span className="controls__num">{String(boutiques.length).padStart(3, '0')}</span>
        </button>
        <FlightReadout />
      </div>

      <div className="controls__center" role="toolbar" aria-label="Globe controls">
        <button className={`ctl ${mode === 'follow' ? 'is-active' : ''}`} onClick={() => (mode === 'follow' ? explore() : follow())} aria-pressed={mode === 'follow'}>
          <span className="ctl__long">{mode === 'follow' ? 'EXIT FOLLOW' : 'FOLLOW THE FLIGHT'}</span>
          <span className="ctl__short">{mode === 'follow' ? 'EXIT' : 'FOLLOW'}</span>
        </button>
        <button className={`ctl ctl--pilot ${mode === 'pilot' ? 'is-active' : ''}`} onClick={() => {
            if (mode === 'pilot') return explore();
            enterGameMode();
            pilot();
          }} aria-pressed={mode === 'pilot'}>
          <span className="ctl__long">{mode === 'pilot' ? 'EXIT CONTROL' : 'TAKE CONTROL'}</span>
          <span className="ctl__short">{mode === 'pilot' ? 'EXIT' : 'CONTROL'}</span>
        </button>
        <button className={`ctl ${mode === 'explore' ? 'is-active' : ''}`} onClick={() => (free ? explore() : reset())} aria-pressed={mode === 'explore'}>
          <span className="ctl__long">EXPLORE THE WORLD</span>
          <span className="ctl__short">EXPLORE</span>
        </button>
        <button className="ctl ctl--icon" onClick={togglePause} aria-label={paused ? 'Resume flight' : 'Pause flight'} title={paused ? 'Resume flight' : 'Pause flight'}>
          {paused ? (
            <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
              <path d="M1 1l8 5-8 5z" fill="currentColor" />
            </svg>
          ) : (
            <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
              <path d="M2 1v10M8 1v10" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          )}
          <span className="ctl__text">{paused ? 'RESUME' : 'PAUSE'}</span>
        </button>
        <button className="ctl ctl--icon" onClick={reset} aria-label="Reset view" title="Reset view">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M10.5 6A4.5 4.5 0 1 1 6 1.5h3M7.5 0l1.5 1.5L7.5 3" fill="none" stroke="currentColor" />
          </svg>
          <span className="ctl__text">RESET</span>
        </button>
      </div>

      <div className="controls__right label">
        {mode === 'pilot' ? (
          <>
            <span className="hint-desktop">MOUSE TO STEER · SCROLL FOR SPEED · ESC TO EXIT</span>
            <span className="hint-touch">DRAG TO STEER</span>
          </>
        ) : (
          <>
            <span className="hint-desktop">DRAG TO ROTATE · SCROLL TO ZOOM</span>
            <span className="hint-touch">DRAG TO ROTATE · PINCH TO ZOOM</span>
          </>
        )}
      </div>
    </footer>
  );
}
