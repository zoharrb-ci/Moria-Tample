import { CheckCircle2, Gamepad2, HelpCircle, X } from 'lucide-react';
import { useState } from 'react';
import { HISTORICAL_SOURCES, RIDDLES, VALIDATION_LIMITS } from '../data/content';
import type { HistoricalSource, ReflectionTag, StationConfig } from '../types';
import { BreathingPacer } from './BreathingPacer';
import { SourceImageCard } from './SourceImageCard';

interface StationModalProps {
  station: StationConfig | null; // null represents Entrance Riddle #1
  riddlesSolved: boolean[];
  stationCompleted: boolean;
  onSolveRiddle: (riddleNumber: number, isCorrect: boolean, stationId: number | null) => void;
  onSaveReflection: (tag: ReflectionTag, title: string, text: string, riddleNumber: number) => void;
  onLaunchArcade: (stationId: number) => void;
  onZoomSource: (source: HistoricalSource) => void;
  onClose: () => void;
}

export function StationModal({
  station,
  riddlesSolved,
  stationCompleted,
  onSolveRiddle,
  onSaveReflection,
  onLaunchArcade,
  onZoomSource,
  onClose,
}: StationModalProps) {
  const [reflectionText, setReflectionText] = useState('');
  const [hintOpen, setHintOpen] = useState<Record<number, boolean>>({});
  const [wrongMsg, setWrongMsg] = useState<Record<number, string>>({});

  const isEntrance = station === null;
  const riddles = isEntrance
    ? RIDDLES.filter((r) => r.number === 1)
    : RIDDLES.filter((r) => station.riddleNumbers.includes(r.number));

  const sources = isEntrance
    ? HISTORICAL_SOURCES.filter((s) => s.id === 'temple_facade' || s.id === 'high_priest')
    : HISTORICAL_SOURCES.filter((s) => station.sourceIds.includes(s.id));

  const accentHex = isEntrance ? '#d4a017' : station.hex;
  const activeTag: ReflectionTag = isEntrance ? '#פנינו_אל_המרכז' : station.tag;
  const activeTitle = isEntrance ? 'חדר כניסה: פנינו אל המרכז' : station.name;

  const handleSave = () => {
    const trimmed = reflectionText.trim();
    if (!trimmed) return;
    onSaveReflection(activeTag, activeTitle, trimmed, riddles[0]?.number ?? 0);
    setReflectionText('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeTitle}
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/72"
    >
      <div className="hud-surface-strong max-w-3xl w-full rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden text-right">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b hairline-divider">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-stone-400">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: accentHex }}
                aria-hidden="true"
              />
              <span>{isEntrance ? 'תחנת פתיחה · חידה 1' : station.ringName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeTag}</span>
              {!isEntrance && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-semibold" style={{ color: accentHex }}>
                    תו צופן: {station.codeChar}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f8f3e8]">
              {activeTitle}
            </h2>
            <p className="text-xs text-stone-300">
              {isEntrance
                ? 'כיוון התפילה המשותף אל ירושלים · ברכות ל ע"א'
                : station.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת החלון"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto subtle-scroll p-6 space-y-6">
          {/* Somatic exercise + animated breathing pacer */}
          <section className="rounded-xl bg-slate-900/65 border hairline-divider p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-amber-300">
              <span className="font-semibold">
                {isEntrance ? 'התנסות גופנית: הפניית הגוף לכיוון משותף' : station.somaticTitle}
              </span>
              <span className="tabular-nums text-stone-400">
                {isEntrance ? '30 שנ׳' : `${station.somaticDurationSec} שנ׳`}
              </span>
            </div>
            <p className="text-sm text-stone-200 leading-relaxed">
              {isEntrance
                ? 'שבו או עמדו יציב ליד הכיסא. הפנו את כפות הרגליים, האגן והחזה לכיוון אחד משותף למשך 30 שניות — כנגד תנועת התפילה של קהילות העולם אל ירושלים.'
                : station.exercise}
            </p>
            <BreathingPacer
              accentHex={accentHex}
              inhale={isEntrance ? 4 : station.breathPattern.inhale}
              hold={isEntrance ? 2 : station.breathPattern.hold}
              exhale={isEntrance ? 5 : station.breathPattern.exhale}
            />
          </section>

          {/* Bloom riddles for this station */}
          <section className="space-y-4">
            {riddles.map((r) => {
              const solved = Boolean(riddlesSolved[r.number - 1]);
              return (
                <div
                  key={r.number}
                  className="rounded-xl bg-slate-900/45 border hairline-divider p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400">
                    <span>
                      חידה {r.number} · {r.bloomLevel} · רמה {r.difficulty}
                    </span>
                    {solved && (
                      <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        נפתרה בהצלחה
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-stone-100 leading-snug">
                    {r.question}
                  </div>
                  <div className="space-y-2">
                    {r.options.map((opt, idx) => {
                      const isCorrectChoice = solved && idx === r.correctIdx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            if (idx === r.correctIdx) {
                              setWrongMsg((p) => ({ ...p, [r.number]: '' }));
                              onSolveRiddle(r.number, true, isEntrance ? null : station.id);
                            } else {
                              setWrongMsg((p) => ({
                                ...p,
                                [r.number]: 'לא בדיוק — עצרו רגע, עיינו ברמז או במקור ההיסטורי ונסו שוב.',
                              }));
                              onSolveRiddle(r.number, false, isEntrance ? null : station.id);
                            }
                          }}
                          className={`w-full text-right px-4 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer ${
                            isCorrectChoice
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100 font-medium'
                              : 'bg-slate-800/70 hover:bg-slate-700/80 border-white/10 text-stone-200'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setHintOpen((p) => ({ ...p, [r.number]: !p[r.number] }))
                      }
                      className="flex items-center gap-1 text-xs text-amber-300/90 hover:text-amber-200 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{hintOpen[r.number] ? 'הסתר רמז' : 'הצג רמז'}</span>
                    </button>
                    {wrongMsg[r.number] && (
                      <span className="text-xs text-rose-300">{wrongMsg[r.number]}</span>
                    )}
                  </div>
                  {hintOpen[r.number] && (
                    <p className="text-xs text-amber-100/90 bg-amber-500/10 border border-amber-400/25 rounded-lg p-2.5">
                      {r.hint}
                    </p>
                  )}
                  {solved && (
                    <p className="text-xs text-emerald-200/90 bg-emerald-500/10 border border-emerald-400/25 rounded-lg p-2.5">
                      {r.insight}
                    </p>
                  )}
                </div>
              );
            })}
          </section>

          {/* Attached Historical Reference Sources Gallery */}
          {sources.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-stone-300">
                מקורות חזותיים ורמזים היסטוריים לשער זה
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sources.map((src) => (
                  <SourceImageCard
                    key={src.id}
                    source={src}
                    onZoom={onZoomSource}
                    compact
                  />
                ))}
              </div>
            </section>
          )}

          {/* Reflection input */}
          <section className="space-y-2 pt-2 border-t hairline-divider">
            <label
              htmlFor="station-reflection"
              className="block text-xs font-semibold text-stone-200"
            >
              {isEntrance
                ? 'תובנה קצרה ליומן: מהו ה"מרכז" המאחד בכיתה או בקהילה שלכם?'
                : station.reflectPrompt}
            </label>
            <textarea
              id="station-reflection"
              rows={2}
              maxLength={VALIDATION_LIMITS.REFLECTION_TEXT_MAX}
              value={reflectionText}
              onChange={(e) => setReflectionText(e.target.value)}
              placeholder="כתבו כאן משפט או שניים שיישמרו ביומן הרפלקציה..."
              className="w-full rounded-xl bg-slate-950/80 border hairline-divider p-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-400"
            />
            <div className="flex justify-between items-center text-[11px] text-stone-500 tabular-nums">
              <span>
                {reflectionText.length} / {VALIDATION_LIMITS.REFLECTION_TEXT_MAX}
              </span>
              <button
                type="button"
                onClick={handleSave}
                disabled={!reflectionText.trim()}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                שמירה ליומן
              </button>
            </div>
          </section>
        </div>

        {/* Footer CTA */}
        {!isEntrance && (
          <div className="px-6 py-4 border-t hairline-divider bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-stone-300">
              אתגר תלת־ממדי: <strong className="text-stone-100">{station.arcadeTitle}</strong>
              {stationCompleted && (
                <span className="text-emerald-300 mr-2">· הושלם</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onLaunchArcade(station.id)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-4 h-4" aria-hidden="true" />
              <span>הפעלת אתגר 3D</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
