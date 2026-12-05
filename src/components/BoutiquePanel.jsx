import { useEffect, useRef, useState } from 'react';
import Storefront from './Storefront.jsx';
import { boutiqueById, campaignFor, roomUrl, useStore } from '../store.js';
import { formatCoord } from '../utils/coordinates.js';

const categoryLabel = (c) => (c === 'flagship-boutique' ? 'FLAGSHIP BOUTIQUE' : c === 'manufacture' ? 'MANUFACTURE' : 'BOUTIQUE');

// Campaign extensions render only when real content exists in
// src/data/campaign.json — nothing is shown as a placeholder.
function CampaignExtensions({ content }) {
  if (!content) return null;
  return (
    <section className="panel__campaign" aria-label="Why not. At this boutique">
      <p className="label">WHY NOT. · AT THIS BOUTIQUE</p>
      {content.video && (
        <video className="panel__media" src={content.video.src} poster={content.video.poster} controls playsInline preload="none">
          {content.video.captions && <track kind="captions" src={content.video.captions} default />}
        </video>
      )}
      {content.installationPhotos?.length > 0 && (
        <div className="panel__gallery">
          {content.installationPhotos.map((p) => (
            <figure key={p.src}>
              <img src={p.src} alt={p.alt} loading="lazy" />
              {p.credit && <figcaption>{p.credit}</figcaption>}
            </figure>
          ))}
        </div>
      )}
      {content.story && <p className="panel__story">{content.story}</p>}
      {content.links?.map((l) => (
        <a key={l.href} className="btn btn--ghost" href={l.href} target="_blank" rel="noopener noreferrer">
          {l.label}
        </a>
      ))}
    </section>
  );
}

export default function BoutiquePanel() {
  const selectedId = useStore((s) => s.selectedId);
  const flight = useStore((s) => s.flight);
  // Keep the last boutique mounted while the panel slides out.
  const [shown, setShown] = useState(null);
  const closeRef = useRef();
  useEffect(() => {
    if (selectedId) {
      setShown(selectedId);
      setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 50);
    }
  }, [selectedId]);
  const b = shown ? boutiqueById[shown] : null;
  const open = Boolean(selectedId);
  const arrived = flight.holding && flight.toId === selectedId;

  return (
    <aside className={`panel ${open ? 'is-open' : ''}`} aria-label="Boutique details" aria-hidden={!open} inert={open ? undefined : ''}>
      {b && (
        <div className="panel__inner">
          <div className="panel__top">
            <p className="label">IWC SCHAFFHAUSEN</p>
            <button ref={closeRef} className="icon-btn" onClick={() => useStore.getState().closePanel()} aria-label="Close boutique details">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1" />
              </svg>
            </button>
          </div>
          <div className="panel__grab" aria-hidden="true" />

          <p className="panel__category">{categoryLabel(b.category)}</p>
          <h2 className="panel__city">{b.cityDisplay.toUpperCase()}</h2>
          <p className="panel__country">{b.country.toUpperCase()}</p>

          {roomUrl(b.id) && (
            // The six flagships open their own room: the paper-plane boutique.
            // It sits at the top so it is in view as soon as the panel opens.
            <a className="btn btn--more" href={roomUrl(b.id)}>
              <span>ENTER · LEAVE A MESSAGE</span>
              <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
                <path d="M0 5h11M7 1l4 4-4 4" fill="none" stroke="currentColor" />
              </svg>
            </a>
          )}

          <Storefront boutique={b} />

          <hr />
          <dl className="panel__facts">
            <div>
              <dt className="label">BOUTIQUE</dt>
              <dd>{b.label}</dd>
            </div>
            <div>
              <dt className="label">ADDRESS</dt>
              <dd>{b.address}</dd>
            </div>
            <div>
              <dt className="label">COORDINATES</dt>
              <dd className="mono">{formatCoord(b.lat, b.lng)}</dd>
            </div>
            <div>
              <dt className="label">FLIGHT</dt>
              <dd className="panel__status">
                <span className={`dot ${arrived ? 'is-arrived' : ''}`} aria-hidden="true" />
                {arrived ? 'ARRIVED · CIRCLING THE BOUTIQUE' : 'EN ROUTE'}
              </dd>
            </div>
          </dl>
          <hr />

          <div className="panel__actions">
            <a className="btn btn--primary" href={b.url} target="_blank" rel="noopener noreferrer">
              <span>VIEW BOUTIQUE</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M1 9L9 1M3 1h6v6" fill="none" stroke="currentColor" />
              </svg>
            </a>
            <a className="btn btn--ghost" href={b.directionsUrl} target="_blank" rel="noopener noreferrer">
              <span>GET DIRECTIONS</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M1 9L9 1M3 1h6v6" fill="none" stroke="currentColor" />
              </svg>
            </a>
          </div>

          <CampaignExtensions content={campaignFor(b.id)} />

          <p className="panel__source">
            Source: IWC Schaffhausen official store locator, listed as an IWC boutique · checked {b.source.retrieved}. Opening hours and
            services may change; confirm on the boutique page.
          </p>
        </div>
      )}
    </aside>
  );
}
