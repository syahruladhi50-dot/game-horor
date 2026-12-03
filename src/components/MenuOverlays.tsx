import {
  Play,
  RotateCcw,
  Settings,
  Skull,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { GameSettings, HudSnapshot } from '../game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface MainMenuProps {
  hasSavedGame: boolean;
  settings: GameSettings;
  onStartNew: () => void;
  onContinue: () => void;
  onSettingsChange: (next: GameSettings) => void;
}

export function MainMenu({
  hasSavedGame,
  settings,
  onStartNew,
  onContinue,
  onSettingsChange,
}: MainMenuProps) {
  const [panel, setPanel] = useState<'none' | 'settings' | 'controls'>('none');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-between bg-gradient-to-r from-[#050507]/95 via-[#050507]/75 to-[#050507]/35 px-8 py-10 md:px-16">
      {/* Left Navigation Column */}
      <div className="w-full max-w-md">
        <div className="text-xs font-semibold tracking-widest text-[#b08d57]">
          FIRST-PERSON SURVIVAL HORROR
        </div>
        <h1 className="font-display mt-2 text-4xl font-bold tracking-wide text-[#f2eee4] sm:text-5xl">
          THE ABANDONED HOUSE
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#a8a296]">
          Terjebak di dalam rumah tua yang ditinggalkan. Temukan tiga kunci yang hilang, pecahkan teka-teki ruang studi, jaga daya sentermu, dan kabur sebelum sosok itu menangkapmu.
        </p>

        <div className="mt-8 flex flex-col gap-3 max-w-xs">
          <button
            type="button"
            onClick={onStartNew}
            className="flex items-center justify-between bg-[#9e1b1b] px-5 py-3.5 text-sm font-semibold tracking-wider text-white transition-colors hover:bg-[#ba2424]"
          >
            <span>MULAI BERMAIN</span>
            <Play className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!hasSavedGame}
            onClick={onContinue}
            className={`flex items-center justify-between border px-5 py-3 text-sm font-semibold tracking-wider transition-colors ${
              hasSavedGame
                ? 'border-white/25 bg-[#121110]/90 text-[#ece8de] hover:border-[#b08d57]'
                : 'cursor-not-allowed border-white/10 bg-[#0b0b0c]/60 text-[#595650]'
            }`}
          >
            <span>LANJUTKAN</span>
            <span className="text-xs font-normal">
              {hasSavedGame ? 'Sesi Tersimpan' : 'Kosong'}
            </span>
          </button>

          <div className="mt-1 flex gap-3">
            <button
              type="button"
              onClick={() =>
                setPanel((p) => (p === 'settings' ? 'none' : 'settings'))
              }
              className={`flex flex-1 items-center justify-center gap-2 border px-4 py-2.5 text-xs font-medium transition-colors ${
                panel === 'settings'
                  ? 'border-[#b08d57] bg-[#1a1712] text-[#f2ece0]'
                  : 'border-white/15 bg-[#0c0b0d]/85 text-[#c7c2b6] hover:border-white/30'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Pengaturan</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPanel((p) => (p === 'controls' ? 'none' : 'controls'))
              }
              className={`flex flex-1 items-center justify-center gap-2 border px-4 py-2.5 text-xs font-medium transition-colors ${
                panel === 'controls'
                  ? 'border-[#b08d57] bg-[#1a1712] text-[#f2ece0]'
                  : 'border-white/15 bg-[#0c0b0d]/85 text-[#c7c2b6] hover:border-white/30'
              }`}
            >
              <span>Kontrol & Misi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Context Panel (Settings or Controls) */}
      {panel === 'settings' && (
        <div className="hidden md:block w-full max-w-sm border border-white/15 bg-[#0b0b0d]/94 p-6">
          <h2 className="font-display text-lg font-bold text-[#ede9df]">
            Pengaturan Game
          </h2>
          <SettingsForm settings={settings} onChange={onSettingsChange} />
        </div>
      )}

      {panel === 'controls' && (
        <div className="hidden md:block w-full max-w-md border border-white/15 bg-[#0b0b0d]/94 p-6">
          <h2 className="font-display text-lg font-bold text-[#ede9df]">
            Kontrol & Panduan Bertahan Hidup
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-y-2.5 text-xs">
            <span className="text-[#9b968c]">W / A / S / D</span>
            <span className="text-[#ede9df]">Berjalan ke segala arah</span>
            <span className="text-[#9b968c]">SHIFT</span>
            <span className="text-[#ede9df]">Berlari (lebih cepat & bising)</span>
            <span className="text-[#9b968c]">CTRL atau C</span>
            <span className="text-[#ede9df]">Jongkok (lebih senyap)</span>
            <span className="text-[#9b968c]">F</span>
            <span className="text-[#ede9df]">Nyalakan / matikan senter</span>
            <span className="text-[#9b968c]">E atau Klik Kiri</span>
            <span className="text-[#ede9df]">Ambil item, buka pintu, periksa</span>
            <span className="text-[#9b968c]">P atau ESC</span>
            <span className="text-[#ede9df]">Pause permainan</span>
          </div>
          <div className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#a8a296]">
            Jika monster melihatmu, larilah berputar melewati lorong atau ruangan lain. Matikan senter dan berjongkok di sudut gelap untuk bersembunyi.
          </div>
        </div>
      )}
    </div>
  );
}

interface SettingsFormProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
}

export function SettingsForm({ settings, onChange }: SettingsFormProps) {
  return (
    <div className="mt-4 space-y-5">
      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-[#d6d0c4]">
            <Volume2 className="h-3.5 w-3.5 text-[#b08d57]" />
            Volume Suara
          </span>
          <span className="font-mono-tabular text-[#b08d57]">
            {Math.round(settings.masterVolume * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.masterVolume}
          onChange={(e) =>
            onChange({ ...settings, masterVolume: Number(e.target.value) })
          }
          className="mt-2 w-full accent-[#b08d57]"
        />
      </div>

      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#d6d0c4]">Sensitivitas Mouse</span>
          <span className="font-mono-tabular text-[#b08d57]">
            {settings.mouseSensitivity.toFixed(1)}x
          </span>
        </div>
        <input
          type="range"
          min={0.2}
          max={2.5}
          step={0.1}
          value={settings.mouseSensitivity}
          onChange={(e) =>
            onChange({ ...settings, mouseSensitivity: Number(e.target.value) })
          }
          className="mt-2 w-full accent-[#b08d57]"
        />
      </div>

      <label className="flex cursor-pointer items-center justify-between border-t border-white/10 pt-4 text-xs text-[#d6d0c4]">
        <span>Bayangan Realistis (Shadows)</span>
        <input
          type="checkbox"
          checked={settings.shadowsEnabled}
          onChange={(e) =>
            onChange({ ...settings, shadowsEnabled: e.target.checked })
          }
          className="h-4 w-4 accent-[#b08d57]"
        />
      </label>
    </div>
  );
}

interface PauseMenuProps {
  settings: GameSettings;
  onResume: () => void;
  onRestart: () => void;
  onQuitToMenu: () => void;
  onSettingsChange: (next: GameSettings) => void;
}

export function PauseMenu({
  settings,
  onResume,
  onRestart,
  onQuitToMenu,
  onSettingsChange,
}: PauseMenuProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050507]/86 p-6">
      <div className="w-full max-w-md border border-white/15 bg-[#0d0c0e] p-6">
        <div className="text-xs font-semibold tracking-widest text-[#b08d57]">
          PERMAINAN DIJEDA
        </div>
        <h2 className="font-display mt-1 text-2xl font-bold text-[#f2eee4]">
          PAUSE MENU
        </h2>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full bg-[#9e1b1b] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#b82525]"
          >
            LANJUTKAN
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2 border border-white/15 bg-[#151417] py-2.5 text-xs font-semibold text-[#e6e2d8] transition-colors hover:border-white/35"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>ULANGI DARI AWAL</span>
          </button>
          <button
            type="button"
            onClick={onQuitToMenu}
            className="w-full border border-white/15 py-2.5 text-xs font-semibold text-[#b5b0a4] transition-colors hover:border-white/35 hover:text-white"
          >
            SIMPAN & MENU UTAMA
          </button>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4">
          <SettingsForm settings={settings} onChange={onSettingsChange} />
        </div>
      </div>
    </div>
  );
}

interface EndScreenProps {
  variant: 'gameover' | 'escaped';
  hud: HudSnapshot;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function EndScreen({
  variant,
  hud,
  onRestart,
  onMainMenu,
}: EndScreenProps) {
  const isWin = variant === 'escaped';
  const keysFound = hud.keys.filter((k) => k.collected).length;
  const cluesFound = hud.clues.filter((c) => c.found).length;

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center justify-center p-6 ${
        isWin ? 'bg-[#070a0e]/92' : 'bg-[#120404]/92'
      }`}
    >
      <div className="w-full max-w-md border border-white/15 bg-[#0b0a0c] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border border-white/15 bg-white/5">
          {isWin ? (
            <Sparkles className="h-6 w-6 text-[#d4a94f]" />
          ) : (
            <Skull className="h-6 w-6 text-[#d93838]" />
          )}
        </div>

        <div
          className={`mt-4 text-xs font-semibold tracking-widest ${
            isWin ? 'text-[#89c499]' : 'text-[#d94848]'
          }`}
        >
          {isWin ? 'MISI SELESAI' : 'TERTANGKAP DI DALAM RUMAH'}
        </div>

        <h2 className="font-display mt-1 text-4xl font-bold text-[#f4f0e6]">
          {isWin ? 'YOU ESCAPED' : 'GAME OVER'}
        </h2>

        <p className="mt-3 text-sm text-[#a8a296]">
          {isWin
            ? 'Kamu berhasil membuka ketiga gembok pintu utama dan lolos ke malam yang dingin.'
            : 'Sosok penunggu rumah tua itu menemukanmu di dalam kegelapan.'}
        </p>

        <div className="mt-6 grid grid-cols-3 border-y border-white/10 py-4 text-xs">
          <div>
            <div className="text-[#8f8a80]">Waktu</div>
            <div className="font-mono-tabular mt-1 text-base font-bold text-[#f2eee4]">
              {formatTime(hud.elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[#8f8a80]">Kunci</div>
            <div className="font-mono-tabular mt-1 text-base font-bold text-[#f2eee4]">
              {keysFound}/3
            </div>
          </div>
          <div>
            <div className="text-[#8f8a80]">Petunjuk</div>
            <div className="font-mono-tabular mt-1 text-base font-bold text-[#f2eee4]">
              {cluesFound}/4
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className={`w-full py-3 text-sm font-semibold tracking-wider text-white transition-colors ${
              isWin
                ? 'bg-[#2a6b48] hover:bg-[#338258]'
                : 'bg-[#9e1b1b] hover:bg-[#b82525]'
            }`}
          >
            {isWin ? 'MAIN LAGI' : 'COBA LAGI'}
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full border border-white/15 py-2.5 text-xs font-semibold text-[#b5b0a4] transition-colors hover:border-white/35 hover:text-white"
          >
            MENU UTAMA
          </button>
        </div>
      </div>
    </div>
  );
}
