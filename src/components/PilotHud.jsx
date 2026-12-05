import { useEffect, useRef } from 'react';
import { pilotSpeed, runtime, useStore } from '../store.js';

const STICK_TRAVEL = 44; // px the knob can move from the centre

// One on-screen thumb stick. It springs back to the centre when released and
// reports -1…1 on each axis (up is positive y).
function ThumbStick({ className, label, axis, onChange }) {
  const base = useRef();
  const knob = useRef();
  const active = useRef(null);

  const move = (e) => {
    const r = base.current.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    if (axis === 'y') dx = 0;
    const len = Math.hypot(dx, dy);
    if (len > STICK_TRAVEL) {
      dx *= STICK_TRAVEL / len;
      dy *= STICK_TRAVEL / len;
    }
    knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    onChange(dx / STICK_TRAVEL, -dy / STICK_TRAVEL);
  };
  const release = (e) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    knob.current.style.transform = '';
    base.current.classList.remove('is-held');
    onChange(0, 0);
  };

  return (
    <div
      ref={base}
      className={`stick ${className}`}
      role="presentation"
      onPointerDown={(e) => {
        e.preventDefault();
        active.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Some browsers refuse capture for synthetic or already-ended touches.
        }
        base.current.classList.add('is-held');
        move(e);
      }}
      onPointerMove={(e) => active.current === e.pointerId && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="stick__knob" ref={knob} />
      <span className="stick__label label">{label}</span>
    </div>
  );
}

// A quiet reticle for pilot mode: the orange dot shows where you are steering.
// On touch screens, two thumb sticks: speed on the left, steering on the right.
export default function PilotHud() {
  const on = useStore((s) => s.mode === 'pilot');
  const dot = useRef();
  const gauge = useRef();
  const speedText = useRef();

  useEffect(() => {
    if (!on) return;
    let id;
    const tick = () => {
      const p = runtime.pilot;
      const x = Math.max(-1, Math.min(1, p.x + p.keyX));
      const y = Math.max(-1, Math.min(1, p.y + p.keyY));
      const scale = (p.boost ? 1.5 : 1) * (1 + p.throttle * 0.4);
      if (dot.current) dot.current.style.transform = `translate(${x * 60}px, ${-y * 60}px) scale(${scale})`;
      const speed = pilotSpeed(p);
      // 0.35× … 4.4× (full speed with boost) mapped onto the gauge.
      if (gauge.current) gauge.current.style.transform = `scaleY(${Math.min(1, (speed - 0.3) / 2)})`;
      if (speedText.current) speedText.current.textContent = `${speed.toFixed(1)}×`;
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [on]);

  return (
    <div className={`pilot-hud ${on ? 'is-on' : ''}`} aria-hidden={!on}>
      <p className="pilot-hud__rotate label">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <rect x="7" y="2" width="8" height="14" rx="1.5" fill="none" stroke="currentColor" />
          <path d="M4 18a8 8 0 0 0 14 0M16 16l2 2 2-2" fill="none" stroke="currentColor" />
        </svg>
        TURN YOUR PHONE SIDEWAYS TO FLY
      </p>
      {on && (
        <button className="pilot-hud__exit ctl" onClick={() => useStore.getState().explore()}>
          EXIT
        </button>
      )}
      <div className="pilot-hud__speed" aria-hidden="true">
        <span className="label">SPEED</span>
        <span className="pilot-hud__gauge">
          <span ref={gauge} />
        </span>
        <span className="pilot-hud__speed-value" ref={speedText}>
          1.0×
        </span>
        <span className="pilot-hud__speed-hint label">SCROLL · Q / E</span>
      </div>
      <div className="pilot-hud__ring">
        <span className="pilot-hud__stick" ref={dot} />
      </div>
      {on && (
        <div className="pilot-sticks">
          <ThumbStick className="stick--speed" label="SPEED" axis="y" onChange={(_, y) => (runtime.pilot.throttle = y)} />
          <ThumbStick
            className="stick--steer"
            label="STEER"
            onChange={(x, y) => {
              runtime.pilot.x = x;
              runtime.pilot.y = y;
            }}
          />
        </div>
      )}
    </div>
  );
}
