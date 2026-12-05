import { useEffect } from 'react';
import Scene from './components/Scene.jsx';
import Navigation from './components/Navigation.jsx';
import Hero from './components/Hero.jsx';
import BoutiqueSearch from './components/BoutiqueSearch.jsx';
import BoutiquePanel from './components/BoutiquePanel.jsx';
import GlobeControls from './components/GlobeControls.jsx';
import PilotHud from './components/PilotHud.jsx';
import MiniMap from './components/MiniMap.jsx';
import MaterialPicker from './components/MaterialPicker.jsx';
import InstallHint from './components/InstallHint.jsx';
import { isFreeFlight, useStore } from './store.js';
import { exitGameMode } from './utils/device.js';

export default function App() {
  const mode = useStore((s) => s.mode);
  const selectedId = useStore((s) => s.selectedId);
  const searchOpen = useStore((s) => s.searchOpen);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const s = useStore.getState();
      if (s.selectedId) s.closePanel();
      else if (s.searchOpen) s.setSearchOpen(false);
      else if (isFreeFlight(s.mode)) s.explore();
    };
    window.addEventListener('keydown', onKey);
    // Leaving pilot mode hands the phone back: no more full screen or landscape lock.
    const unsub = useStore.subscribe((state, prev) => {
      if (prev.mode === 'pilot' && state.mode !== 'pilot') exitGameMode();
    });
    return () => {
      window.removeEventListener('keydown', onKey);
      unsub();
    };
  }, []);

  return (
    <div className={`app mode-${mode} ${selectedId ? 'has-selection' : ''} ${searchOpen ? 'has-search' : ''}`}>
      <div className="stage">
        <Scene />
      </div>
      <div className="vignette" aria-hidden="true" />
      <Navigation />
      <main className="overlay">
        <Hero />
        <BoutiqueSearch />
        <PilotHud />
        <MiniMap />
      </main>
      <BoutiquePanel />
      <MaterialPicker />
      <GlobeControls />
      <InstallHint />
      <p className="credit">
        Concept · Earth imagery: NASA Visible Earth / Earth Observatory · Boutique data: IWC official store locator
      </p>
    </div>
  );
}
