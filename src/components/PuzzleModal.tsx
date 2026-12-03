import { ChevronDown, ChevronUp, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { ClueRecord, PUZZLE_CODE } from '../game/types';

interface PuzzleModalProps {
  clues: ClueRecord[];
  onDigitChange: () => void;
  onSolve: () => void;
  onClose: () => void;
}

export function PuzzleModal({
  clues,
  onDigitChange,
  onSolve,
  onClose,
}: PuzzleModalProps) {
  const [digits, setDigits] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stepDigit = (index: number, delta: number) => {
    onDigitChange();
    setErrorMsg(null);
    setDigits((prev) => {
      const next: [number, number, number, number] = [...prev] as [
        number,
        number,
        number,
        number,
      ];
      next[index] = (next[index] + delta + 10) % 10;
      return next;
    });
  };

  const handleSubmit = () => {
    const entered = digits.join('');
    if (entered === PUZZLE_CODE) {
      onSolve();
    } else {
      setErrorMsg('Kombinasi kode salah. Periksa kembali petunjuk di dalam rumah.');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050507]/88 p-6">
      <div className="w-full max-w-2xl border border-white/15 bg-[#0e0d0c] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#b08d57]">
              <Lock className="h-4 w-4" />
              <span>TEKA-TEKI RUANG STUDI</span>
            </div>
            <h2 className="font-display mt-1 text-2xl font-bold text-[#ede9df]">
              Peti Kombinasi 4 Digit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs font-medium text-[#b5b0a4] transition-colors hover:border-white/35 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Tutup</span>
          </button>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-2">
          {/* Combination Dial */}
          <div className="flex flex-col justify-between border border-white/10 bg-[#151412] p-5">
            <div>
              <p className="text-xs text-[#9b968c]">
                Putar keempat angka sesuai urutan petunjuk: Jam Foyer, Cermin Kamar, Lilin Ruang Makan, Goresan Studi.
              </p>

              <div className="mt-5 grid grid-cols-4 gap-3">
                {digits.map((d, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col items-center border border-white/15 bg-[#090908] py-2"
                  >
                    <button
                      type="button"
                      onClick={() => stepDigit(idx, 1)}
                      aria-label={`Tambah digit ${idx + 1}`}
                      className="flex h-9 w-full items-center justify-center text-[#b5b0a4] transition-colors hover:text-[#d4a94f]"
                    >
                      <ChevronUp className="h-5 w-5" />
                    </button>
                    <span className="font-mono-tabular my-1 text-3xl font-bold text-[#f2ece0]">
                      {d}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepDigit(idx, -1)}
                      aria-label={`Kurangi digit ${idx + 1}`}
                      className="flex h-9 w-full items-center justify-center text-[#b5b0a4] transition-colors hover:text-[#d4a94f]"
                    >
                      <ChevronDown className="h-5 w-5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5">
              {errorMsg && (
                <p className="mb-3 text-xs font-medium text-[#e05252]">
                  {errorMsg}
                </p>
              )}
              <button
                type="button"
                onClick={handleSubmit}
                className="w-full bg-[#9e1b1b] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#b82525]"
              >
                Buka Peti
              </button>
            </div>
          </div>

          {/* Clue Journal */}
          <div className="border border-white/10 bg-[#121110] p-5">
            <h3 className="text-xs font-semibold tracking-wider text-[#b08d57]">
              CATATAN PETUNJUK ({clues.filter((c) => c.found).length}/4)
            </h3>
            <div className="mt-3 space-y-3">
              {clues.map((c, idx) => (
                <div
                  key={c.id}
                  className="border-b border-white/10 pb-2.5 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#e6e2d8]">
                      0{idx + 1}. {c.title}
                    </span>
                    <span className="font-mono-tabular text-[#c7a461]">
                      {c.found ? `Angka: ${c.digit}` : 'Belum diperiksa'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#8f8a80]">
                    {c.found ? c.description : `Lokasi: ${c.room}`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
