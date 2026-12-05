import { useEffect, useState } from 'react';

// A photo of the boutique's street front, under its location. A supplied
// `imageUrl` always wins. Otherwise, when a Google Maps key is set in
// .env.local (VITE_GOOGLE_MAPS_KEY), Street View shows the nearest outdoor
// panorama, turned toward the boutique's coordinates. The free metadata
// request is checked first, so places with no coverage show nothing at all.
const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;
const coverage = new Map(); // boutique id → Promise<boolean>

function hasStreetView(b) {
  if (!coverage.has(b.id)) {
    const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${b.lat},${b.lng}&radius=80&source=outdoor&key=${KEY}`;
    coverage.set(
      b.id,
      fetch(url)
        .then((r) => r.json())
        .then((d) => d.status === 'OK')
        .catch(() => false),
    );
  }
  return coverage.get(b.id);
}

export default function Storefront({ boutique: b }) {
  const [streetView, setStreetView] = useState(false);

  useEffect(() => {
    setStreetView(false);
    if (b.imageUrl || !KEY) return;
    let live = true;
    hasStreetView(b).then((ok) => live && setStreetView(ok));
    return () => {
      live = false;
    };
  }, [b]);

  if (b.imageUrl) {
    return (
      <figure className="panel__storefront">
        <img src={b.imageUrl} alt={`The ${b.label} storefront`} loading="lazy" />
        {b.imageCredit && <figcaption>{b.imageCredit}</figcaption>}
      </figure>
    );
  }
  if (!streetView) return null;
  const src = `https://maps.googleapis.com/maps/api/streetview?size=640x400&scale=2&location=${b.lat},${b.lng}&radius=80&source=outdoor&fov=75&pitch=4&key=${KEY}`;
  return (
    <figure className="panel__storefront">
      <img src={src} alt={`Street view near the ${b.label}`} loading="lazy" />
      <figcaption>STREET VIEW · IMAGERY © GOOGLE · MAY NOT SHOW THE BOUTIQUE ITSELF</figcaption>
    </figure>
  );
}
