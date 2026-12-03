/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import {
  EndScreen,
  MainMenu,
  PauseMenu,
} from './components/MenuOverlays';
import { PuzzleModal } from './components/PuzzleModal';
import { HorrorGameEngine } from './game/engine';
import {
  DEFAULT_SETTINGS,
  GameScreen,
  GameSettings,
  HudSnapshot,
  INITIAL_CLUES,
  INITIAL_KEYS,
  SavedGameState,
} from './game/types';

const SAVE_STORAGE_KEY = 'abandoned_house_save_v1';
const SETTINGS_STORAGE_KEY = 'abandoned_house_settings_v1';

const INITIAL_HUD: HudSnapshot = {
  battery: 100,
  stamina: 100,
  flashlightOn: true,
  stance: 'standing',
  keys: INITIAL_KEYS,
  clues: INITIAL_CLUES,
  puzzleSolved: false,
  batteriesCollected: 0,
  elapsedSeconds: 0,
  promptText: null,
  promptSubtext: null,
  toastText: null,
  dangerLevel: 0,
  monsterState: 'dormant',
  pointerLocked: false,
  isSoftwareGl: false,
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

function loadSavedGame(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as SavedGameState;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(
    loadSavedGame,
  );
  const [contextLost, setContextLost] = useState(false);

  // Initialize Three.js WebGL Engine once in isolated mount container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new HorrorGameEngine(mount, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onScreenChange: (nextScreen) => setScreen(nextScreen),
      onOpenPuzzle: () => setScreen('puzzle'),
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once so React state changes never tear down the WebGL canvas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistSave = useCallback((save: SavedGameState | null) => {
    setSavedGame(save);
    try {
      if (save) {
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
      } else {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleStartNew = useCallback(() => {
    persistSave(null);
    engineRef.current?.startNewGame();
  }, [persistSave]);

  const handleContinue = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (savedGame) {
      engine.restoreSaveState(savedGame);
      engine.setScreen('playing');
    }
  }, [savedGame]);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleQuitToMenu = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = engine.getSaveState();
    persistSave(state);
    engine.setScreen('menu');
  }, [persistSave]);

  const handleEndToMenu = useCallback(() => {
    persistSave(null);
    engineRef.current?.setScreen('menu');
  }, [persistSave]);

  const handlePuzzleDigitChange = useCallback(() => {
    engineRef.current?.audio.playPuzzleClick();
  }, []);

  const handlePuzzleSolve = useCallback(() => {
    engineRef.current?.solvePuzzle();
  }, []);

  const handlePuzzleClose = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050507]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="THE ABANDONED HOUSE 3D Viewport"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060608] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#100f12] p-6">
            <h2 className="font-display text-xl font-bold text-[#f2eee4]">
              Konteks WebGL Terputus
            </h2>
            <p className="mt-2 text-sm text-[#9b968c]">
              Grafis 3D sedang memulihkan diri. Muat ulang halaman jika tampilan belum kembali.
            </p>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          hasSavedGame={Boolean(savedGame)}
          settings={settings}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && (
        <GameHud hud={hud} onPauseClick={handlePause} />
      )}

      {/* Study Puzzle Lockbox Modal */}
      {screen === 'puzzle' && (
        <PuzzleModal
          clues={hud.clues}
          onDigitChange={handlePuzzleDigitChange}
          onSolve={handlePuzzleSolve}
          onClose={handlePuzzleClose}
        />
      )}

      {/* Pause Menu */}
      {screen === 'paused' && (
        <PauseMenu
          settings={settings}
          onResume={handleResume}
          onRestart={handleStartNew}
          onQuitToMenu={handleQuitToMenu}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {/* Game Over / Escaped End Screens */}
      {(screen === 'gameover' || screen === 'escaped') && (
        <EndScreen
          variant={screen}
          hud={hud}
          onRestart={handleStartNew}
          onMainMenu={handleEndToMenu}
        />
      )}
    </div>
  );
}
