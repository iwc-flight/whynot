import { useEffect, useState } from 'react';
import { isTouch } from '../utils/device.js';

// On a phone browser, a small note on how to keep the site on the home screen,
// where it opens full screen without the browser's bars. Hidden once it runs
// from the home screen, and for good once dismissed. Android Chrome can offer
// its own install dialog, so there the note gets an Install button instead.
const DISMISSED = 'install-hint-dismissed';

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: fullscreen)').matches ||
  window.navigator.standalone === true;

const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED) === '1';
  } catch {
    return false;
  }
}

const ShareIcon = () => (
  <svg width="13" height="16" viewBox="0 0 13 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <path d="M6.5 1v9.5M3.5 4l3-3 3 3M4 6.5H1.5v8.5h10V6.5H9" />
  </svg>
);

export default function InstallHint() {
  const [show, setShow] = useState(false);
  const [prompt, setPrompt] = useState(null);

  useEffect(() => {
    if (!isTouch() || isStandalone() || wasDismissed()) return;
    // Wait for the opening reveal before asking anything.
    const t = setTimeout(() => setShow(true), 4200);
    const onPrompt = (e) => {
      e.preventDefault();
      setPrompt(e);
    };
    const onInstalled = () => setShow(false);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      clearTimeout(t);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {
      // Storage blocked: it simply shows again next visit.
    }
  };

  const install = async () => {
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === 'accepted') dismiss();
  };

  let how;
  if (prompt) how = <>Install it as an app for the full-screen experience.</>;
  else if (isIOS())
    how = (
      <>
        For the full-screen experience, tap <ShareIcon /> Share, then <b>Add to Home Screen</b>.
      </>
    );
  else
    how = (
      <>
        For the full-screen experience, open the browser menu <b>⋮</b>, then <b>Add to Home screen</b>.
      </>
    );

  return (
    <aside className={`install-hint ${show ? 'is-shown' : ''}`} aria-hidden={!show}>
      <p className="install-hint__text">
        <span className="label">Keep it on your phone</span>
        <span className="install-hint__how">{how}</span>
      </p>
      {prompt && (
        <button className="install-hint__install" onClick={install} tabIndex={show ? 0 : -1}>
          Install
        </button>
      )}
      <button className="icon-btn install-hint__close" onClick={dismiss} aria-label="Dismiss" tabIndex={show ? 0 : -1}>
        <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
          <path d="M1 1l8 8M9 1L1 9" />
        </svg>
      </button>
    </aside>
  );
}
