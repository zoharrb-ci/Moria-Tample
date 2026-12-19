import { CheckCircle2, MapPin, X } from 'lucide-react';
import { RIDDLES, STATIONS } from '../data/content';

interface RiddlesMapModalProps {
  riddlesSolved: boolean[];
  completedStations: [boolean, boolean, boolean, boolean];
  gateUnlocked: boolean;
  onTeleport: (target: 'entrance' | 'gate' | number) => void;
  onClose: () => void;
}

export function RiddlesMapModal({
  riddlesSolved,
  completedStations,
  gateUnlocked,
  onTeleport,
  onClose,
}: RiddlesMapModalProps) {
  const solvedCount = riddlesSolved.filter(Boolean).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מפת המרחבים וטבלת 8 החידות"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/76"
    >
      <div className="hud-surface-strong max-w-4xl w-full rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden text-right">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b hairline-divider">
          <div>
            <p className="text-xs text-cyan-300 tabular-nums">
              הושלמו {solvedCount} מתוך 8 חידות · {completedStations.filter(Boolean).length} מתוך 4 טבעות
            </p>
            <h2 className="font-display text-2xl font-bold text-[#f8f3e8]">
              מפת השערים ומדרג החידות (טקסונומיית בלום)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת החלון"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto subtle-scroll p-6 space-y-6">
          {/* Quick teleport row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              type="button"
              onClick={() => onTeleport('entrance')}
              className="rounded-xl border hairline-divider bg-slate-900/70 hover:bg-slate-800 px-3 py-3 text-right transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                <span>פתיחה</span>
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div className="text-xs text-stone-200 truncate">פנינו אל המרכז</div>
            </button>
            {STATIONS.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onTeleport(st.id)}
                className="rounded-xl border hairline-divider bg-slate-900/70 hover:bg-slate-800 px-3 py-3 text-right transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span style={{ color: st.hex }}>שער {idx + 1}</span>
                  <span className="text-[11px] text-stone-400 tabular-nums">
                    {completedStations[idx] ? st.codeChar : '·'}
                  </span>
                </div>
                <div className="text-xs text-stone-200 truncate">{st.name}</div>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onTeleport('gate')}
              className="rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-3 text-right transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                <span>סיום</span>
                <span className="text-[11px] tabular-nums">{gateUnlocked ? 'פתוח' : '4ס2מ'}</span>
              </div>
              <div className="text-xs text-stone-100 truncate">שער האינטגרציה</div>
            </button>
          </div>

          {/* Structured table of 8 Bloom riddles */}
          <div className="overflow-x-auto border hairline-divider rounded-xl">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-slate-900/90 text-stone-300">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">נושא החידה</th>
                  <th className="py-2.5 px-3 font-semibold">שלב בלום</th>
                  <th className="py-2.5 px-3 font-semibold">רמה</th>
                  <th className="py-2.5 px-3 font-semibold">מצב</th>
                  <th className="py-2.5 px-3 font-semibold">ניווט</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {RIDDLES.map((r) => {
                  const solved = Boolean(riddlesSolved[r.number - 1]);
                  return (
                    <tr key={r.number} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 px-3 tabular-nums text-stone-400">{r.number}</td>
                      <td className="py-2.5 px-3 font-medium text-stone-100">{r.title}</td>
                      <td className="py-2.5 px-3 text-stone-300">{r.bloomLevel}</td>
                      <td className="py-2.5 px-3 text-stone-300">{r.difficulty}</td>
                      <td className="py-2.5 px-3">
                        {solved ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            הושלם
                          </span>
                        ) : (
                          <span className="text-stone-400">ממתין</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => onTeleport(r.stationId)}
                          className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                        >
                          מעבר לשער
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
