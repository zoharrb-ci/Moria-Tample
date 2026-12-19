import { Compass, LogIn, Volume2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { STATIONS } from '../data/content';
import type { Gender } from '../types';

interface WelcomeOverlayProps {
  gender: Gender;
  onGenderChange: (g: Gender) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onStart: () => void;
}

export function WelcomeOverlay({
  gender,
  onGenderChange,
  user,
  authReady,
  onSignIn,
  onStart,
}: WelcomeOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="פתיחת חדר הבריחה מכל קצוות הלב אל ההר"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#070c16]/55"
    >
      <div className="hud-surface-strong max-w-2xl w-full rounded-2xl p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto subtle-scroll space-y-5 text-right">
        <div className="border-b hairline-divider pb-4 space-y-1.5">
          <p className="text-xs text-amber-300/90 tracking-wide">
            למידה מעוגנת גוף · בית המקדש ואבני החושן · חוויה תלת־ממדית
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#f8f3e8] leading-tight">
            מכל קצוות הלב אל ההר
          </h1>
          <p className="text-sm text-stone-300">
            מסע חושים, תנועה והגות — מהשער אל הציר המאחד של ירושלים
          </p>
        </div>

        <p className="text-sm sm:text-[15px] text-stone-200 leading-relaxed">
          כפי שבאפוס <strong className="text-amber-200">"שר הטבעות"</strong> שבטים שונים מחזיקים
          באיכויות נפרדות ומתאגדים מרצון למסע משותף, כך במורשת היהודית{' '}
          <strong className="text-amber-200">12 אבני החושן</strong> משובצות זו לצד זו בחושן אחד — לא
          כדי למחוק את השונות, אלא כדי לחבר את כולן אל ציר מרכזי אחד. אספו ארבע טבעות של איכויות
          גופניות־תרבותיות ואחדו אותן בסדר הרמוני.
        </p>

        <div className="rounded-xl bg-slate-900/65 border hairline-divider p-4 space-y-1">
          <div className="text-xs font-semibold text-amber-300">מה החדר בודק</div>
          <p className="text-xs sm:text-[13px] text-stone-300 leading-relaxed">
            יכולתם של הלומדים (סטודנטים להוראה, ניהול וייעוץ) לחוות, לנתח ולחבר את תפקידו של בית
            המקדש בירושלים כציר מאחד ומעגן בזהות ובתרבות היהודית — דרך התנסות גופנית (נשימה, כיוון,
            שיווי משקל וסנכרון) ודילמות של שייכות, גיוון וקהילה.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {STATIONS.map((st, idx) => (
            <div
              key={st.id}
              className="rounded-xl bg-slate-900/55 border hairline-divider px-3 py-2.5 space-y-0.5"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-stone-100">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: st.hex }}
                  aria-hidden="true"
                />
                <span>
                  {idx + 1}. {st.ringName.replace('טבעת ', '')}
                </span>
              </div>
              <div className="text-xs text-stone-400 tabular-nums">תו צופן: {st.codeChar}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t hairline-divider">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5 bg-slate-900/70 p-1 rounded-xl border hairline-divider">
              <button
                type="button"
                onClick={() => onGenderChange('female')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  gender === 'female'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                דמות אישה
              </button>
              <button
                type="button"
                onClick={() => onGenderChange('male')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  gender === 'male'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                דמות גבר
              </button>
            </div>

            {authReady && !user && (
              <button
                type="button"
                onClick={onSignIn}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-stone-200 hover:text-amber-200 border hairline-divider transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                התחברות לסנכרון ענן
              </button>
            )}
            {user && (
              <span className="text-xs text-emerald-300/90 whitespace-nowrap">
                מחובר/ת: {user.displayName || user.email}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onStart}
            className="flex items-center gap-2 px-7 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm sm:text-base transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>כניסה למרחב</span>
            <Volume2 className="w-4 h-4 opacity-75" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
