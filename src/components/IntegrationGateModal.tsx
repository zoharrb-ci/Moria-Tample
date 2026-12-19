import { CheckCircle2, HelpCircle, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { INTEGRATION_CODE, STATIONS, VALIDATION_LIMITS } from '../data/content';
import type { ReflectionTag } from '../types';
import { BreathingPacer } from './BreathingPacer';

interface IntegrationGateModalProps {
  completedStations: [boolean, boolean, boolean, boolean];
  gateUnlocked: boolean;
  onUnlockGate: () => void;
  onSaveReflection: (tag: ReflectionTag, title: string, text: string, riddleNumber: number) => void;
  onPrintJournal: () => void;
  onClose: () => void;
}

export function IntegrationGateModal({
  completedStations,
  gateUnlocked,
  onUnlockGate,
  onSaveReflection,
  onPrintJournal,
  onClose,
}: IntegrationGateModalProps) {
  const [codeInput, setCodeInput] = useState(gateUnlocked ? INTEGRATION_CODE : '');
  const [showHint, setShowHint] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [finalText, setFinalText] = useState('');

  const handleSubmit = () => {
    const cleaned = codeInput.trim();
    if (cleaned === INTEGRATION_CODE) {
      setErrorMsg('');
      onUnlockGate();
    } else {
      setErrorMsg('הצופן אינו תואם — בדקו את סדר הטבעות: אמרלד ← ענבר ← טורקיז ← סגול.');
    }
  };

  const handleSaveFinal = () => {
    const trimmed = finalText.trim();
    if (!trimmed) return;
    onSaveReflection('#שער_אינטגרציה', 'תובנה מסכמת · מעגל החושן האנושי', trimmed, 8);
    setFinalText('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="שער האינטגרציה — איחוד חושן המשפט"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/75"
    >
      <div className="hud-surface-strong max-w-xl w-full rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto subtle-scroll p-6 text-right space-y-5">
        <div className="flex items-start justify-between gap-3 border-b hairline-divider pb-3">
          <div>
            <p className="text-xs text-amber-300">חידה 8 · יצירה ואינטגרציה</p>
            <h2 className="font-display text-2xl font-bold text-[#f8f3e8]">
              שער האינטגרציה — איחוד חושן המשפט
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

        {/* Collected rings overview */}
        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          {STATIONS.map((st, idx) => (
            <div
              key={st.id}
              className="rounded-xl p-2.5 border hairline-divider bg-slate-900/60 space-y-1"
            >
              <span
                className="inline-block w-3.5 h-3.5 rounded-full border border-white/30"
                style={{
                  backgroundColor: completedStations[idx] ? st.hex : 'rgba(255,255,255,0.08)',
                }}
              />
              <div className="text-stone-300 truncate">{st.ringName.replace('טבעת ', '')}</div>
              <div className="font-bold text-amber-200 tabular-nums">
                {completedStations[idx] ? st.codeChar : '?'}
              </div>
            </div>
          ))}
        </div>

        {!gateUnlocked && (
          <div className="space-y-3">
            <label htmlFor="integration-code" className="block text-xs text-stone-300">
              הזינו את הצופן בן 4 התווים לפי הסדר: עיגון ← לא־נודע ← איזון ← התכווננות
            </label>
            <div className="flex gap-2">
              <input
                id="integration-code"
                type="text"
                maxLength={4}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit();
                }}
                placeholder="4ס2מ"
                className="flex-1 rounded-xl bg-slate-950/90 border hairline-divider px-4 py-3 text-center text-xl font-bold tracking-[0.3em] text-amber-300"
              />
              <button
                type="button"
                onClick={handleSubmit}
                className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                פתיחת שער
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showHint ? 'הסתר רמז' : 'הצג רמז לצופן'}</span>
              </button>
              {errorMsg && <span className="text-xs text-rose-300">{errorMsg}</span>}
            </div>
            {showHint && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 text-xs text-amber-100">
                סדר האבנים: אמרלד (4) ← ענבר (ס) ← טורקיז (2) ← סגול (מ) · הצופן המלא:{' '}
                <strong className="tracking-widest text-amber-300">{INTEGRATION_CODE}</strong>
              </div>
            )}
          </div>
        )}

        {gateUnlocked && (
          <div className="space-y-4 rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-4">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>השער נפתח — ארבע הטבעות מאוחדות בתנודה הרמונית מעל הר המוריה</span>
            </div>

            <div className="rounded-xl bg-slate-950/60 border hairline-divider p-3.5 space-y-2 text-xs text-stone-200 leading-relaxed">
              <div className="font-semibold text-amber-300">
                פעילות סומטית־קבוצתית: "מעגל החושן האנושי" (60 שנ׳)
              </div>
              <p>
                בגוף האישי: הניחו כף יד אחת על מרכז החזה (מקום החושן — הרגש והאחריות) וכף יד שנייה
                פתוחה קדימה. נשמו באיטיות ושחררו כתפיים.
              </p>
              <p>
                בקבוצה: כל משתתף/ת בוחר/ת איכות אחת (עיגון / לא־נודע / איזון / התכווננות) ומשתף/ת
                במשפט אחד את ה"אבן" הייחודית שהוא/היא מביא/ה לצוות.
              </p>
              <BreathingPacer accentHex="#10b981" inhale={4} hold={2} exhale={6} />
            </div>

            <div className="space-y-2">
              <label htmlFor="final-reflection" className="block text-xs text-stone-200 font-medium">
                שאלת סיום ליומן: מהי ה"אבן" הייחודית שאני מביא/ה לצוות שלי, ואיך ניצור יחד "מרכז
                מאחד ומעגן"?
              </label>
              <textarea
                id="final-reflection"
                rows={3}
                maxLength={VALIDATION_LIMITS.REFLECTION_TEXT_MAX}
                value={finalText}
                onChange={(e) => setFinalText(e.target.value)}
                placeholder="נסחו את התובנה המסכמת או שאלת חקר אישית..."
                className="w-full rounded-xl bg-slate-950/90 border hairline-divider p-3 text-sm text-stone-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onPrintJournal}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border hairline-divider hover:bg-white/10 text-xs font-medium text-amber-200 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ייצוא יומן PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveFinal}
                  disabled={!finalText.trim()}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  שמירת תובנה מסכמת
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
