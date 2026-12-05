import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { MATERIALS, materialById } from '../data/materials.js';

// Choose what the paper plane is made of: IWC's ceramic and titanium cases.
export default function MaterialPicker() {
  const materialId = useStore((s) => s.materialId);
  const setMaterial = useStore((s) => s.setMaterial);
  const current = materialById[materialId];
  // On phones the name is hidden; picking a colour shows it for two seconds.
  // It sits level with the circle that was tapped.
  const [flash, setFlash] = useState(false);
  const [flashY, setFlashY] = useState(0);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const pick = (id, e) => {
    setMaterial(id);
    const b = e.currentTarget;
    setFlashY(b.offsetTop + b.offsetHeight / 2);
    setFlash(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(false), 2000);
  };

  return (
    <div className={`material reveal reveal--7 ${flash ? 'is-flashing' : ''}`} role="radiogroup" aria-label="Plane material" style={{ '--flash-y': `${flashY}px` }}>
      <p className="material__name">
        <span className="label">MATERIAL</span>
        <span className="material__current">{current.name}</span>
        <span className="material__note">{current.note}</span>
      </p>
      <div className="material__swatches">
        {MATERIALS.map((m) => (
          <button
            key={m.id}
            className={`swatch ${m.id === materialId ? 'is-active' : ''}`}
            style={{ '--swatch': m.color, '--swatch-edge': m.crease }}
            role="radio"
            aria-checked={m.id === materialId}
            aria-label={`${m.name}, ${m.note}`}
            title={m.name}
            onClick={(e) => pick(m.id, e)}
          />
        ))}
      </div>
    </div>
  );
}
