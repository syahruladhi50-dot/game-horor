import {
  BatteryCharging,
  Flashlight,
  KeyRound,
  Pause,
  Search,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onPauseClick: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameHud({ hud, onPauseClick }: GameHudProps) {
  const collectedCount = hud.keys.filter((k) => k.collected).length;
  const cluesFound = hud.clues.filter((c) => c.found).length;

  const missionTitle =
    collectedCount < 3
      ? `Cari 3 kunci tersembunyi (${collectedCount}/3)`
      : 'Buka Pintu Utama di Foyer dan kabur!';

  const stanceLabel =
    hud.stance === 'crouching'
      ? 'Jongkok'
      : hud.stance === 'sprinting'
        ? 'Berlari'
        : 'Berdiri';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5">
      {/* Danger Vignette */}
      <div
        className="horror-vignette pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{ opacity: 0.85 }}
      />
      {hud.dangerLevel > 0.05 && (
        <div
          className="danger-vignette pointer-events-none fixed inset-0"
          style={{ opacity: Math.min(0.9, hud.dangerLevel * 0.95) }}
        />
      )}

      {/* Top Row: Mission & Pause */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="max-w-sm border border-white/10 bg-[#0a0a0c]/88 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-[#b08d57]">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold tracking-wider">MISI AKTIF</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-[#9b968c]">
              {formatTime(hud.elapsedSeconds)}
            </span>
          </div>
          <p className="mt-1 text-sm font-semibold text-[#ede9df]">
            {missionTitle}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#9b968c]">
            <span>Petunjuk Teka-Teki: {cluesFound}/4</span>
            <span aria-hidden="true">·</span>
            <span>{hud.puzzleSolved ? 'Peti Studi Terbuka' : 'Peti Studi Terkunci'}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onPauseClick}
          className="pointer-events-auto flex items-center gap-2 border border-white/15 bg-[#0a0a0c]/88 px-3.5 py-2 text-xs font-medium text-[#e6e2d8] transition-colors hover:border-[#b08d57]/60 hover:text-white whitespace-nowrap shrink-0"
        >
          <Pause className="h-3.5 w-3.5" />
          <span>Pause [P]</span>
        </button>
      </div>

      {/* Center: Toast, Crosshair, Interaction Prompt */}
      <div className="relative z-10 flex flex-col items-center justify-center">
        {hud.toastText && (
          <div className="mb-10 max-w-lg border border-[#b08d57]/40 bg-[#0d0c0b]/92 px-5 py-2.5 text-center text-sm font-medium text-[#f2ece0]">
            {hud.toastText}
          </div>
        )}

        {/* Minimal Crosshair */}
        <div
          className={`h-1.5 w-1.5 rounded-full transition-transform duration-150 ${
            hud.promptText
              ? 'scale-150 bg-[#d8b467]'
              : 'bg-white/65'
          }`}
        />

        {/* Interaction Prompt */}
        {hud.promptText && (
          <div className="mt-4 border border-white/15 bg-[#0a0a0c]/92 px-4 py-2 text-center">
            <div className="text-sm font-semibold text-[#f3efe6]">
              {hud.promptText}
            </div>
            {hud.promptSubtext && (
              <div className="mt-0.5 text-xs text-[#c7a461]">
                {hud.promptSubtext}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Row: Flashlight/Stamina (Left) + Lock Hint (Center) + Inventory (Right) */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        {/* Bottom Left: Flashlight & Stamina */}
        <div className="w-64 border border-white/10 bg-[#0a0a0c]/88 px-4 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#e6e2d8]">
              <Flashlight className="h-3.5 w-3.5 text-[#c7a461]" />
              Senter [F]: {hud.flashlightOn ? 'NYALA' : 'MATI'}
            </span>
            <span className="font-mono-tabular text-[#c7a461]">
              {Math.round(hud.battery)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full bg-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                hud.battery < 20 ? 'bg-[#c92a2a]' : 'bg-[#c7a461]'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, hud.battery))}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-[#9b968c]">
            <span>Stamina [Shift]</span>
            <span>{stanceLabel} [Ctrl / C]</span>
          </div>
          <div className="mt-1.5 h-1 w-full bg-white/10">
            <div
              className="h-full bg-[#b5b0a4] transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
            />
          </div>
        </div>

        {/* Bottom Center: Pointer Lock Helper */}
        {!hud.pointerLocked && (
          <div className="hidden md:block border border-white/15 bg-[#0a0a0c]/92 px-4 py-2 text-xs text-[#d6d0c4]">
            Klik area layar untuk mengunci kamera mouse · Atau seret mouse untuk melihat
          </div>
        )}

        {/* Bottom Right: Key Inventory */}
        <div className="w-72 border border-white/10 bg-[#0a0a0c]/88 px-4 py-3">
          <div className="flex items-center justify-between text-xs text-[#9b968c]">
            <span className="font-semibold tracking-wider text-[#e6e2d8]">
              INVENTORY KUNCI
            </span>
            <span className="flex items-center gap-1 font-mono-tabular">
              <BatteryCharging className="h-3.5 w-3.5 text-[#5b8c6b]" />
              {hud.batteriesCollected}/4 Baterai
            </span>
          </div>
          <div className="mt-2 space-y-1.5">
            {hud.keys.map((key) => (
              <div
                key={key.id}
                className="flex items-center justify-between text-xs"
              >
                <span
                  className={`flex items-center gap-2 ${
                    key.collected ? 'font-medium text-[#f0e6cf]' : 'text-[#736f67]'
                  }`}
                >
                  <KeyRound
                    className={`h-3.5 w-3.5 shrink-0 ${
                      key.collected ? 'text-[#d4a94f]' : 'text-[#44423d]'
                    }`}
                  />
                  {key.name}
                </span>
                <span
                  className={`font-mono-tabular ${
                    key.collected ? 'text-[#7fb88f]' : 'text-[#66625a]'
                  }`}
                >
                  {key.collected ? 'Ditemukan' : 'Belum'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
