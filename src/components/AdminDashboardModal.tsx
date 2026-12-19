import { Download, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  fetchAllSubmissionsForAdmin,
  fetchStudentReflectionsForAdmin,
} from '../firebase';
import type { ReflectionEntry, SubmissionSummary } from '../types';

interface AdminDashboardModalProps {
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onClose: () => void;
}

export function AdminDashboardModal({
  user,
  isAdmin,
  onSignIn,
  onClose,
}: AdminDashboardModalProps) {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<SubmissionSummary | null>(null);
  const [studentReflections, setStudentReflections] = useState<ReflectionEntry[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchAllSubmissionsForAdmin();
      setSubmissions(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? 'שגיאה בטעינת נתוני הענן — ודאו הרשאת מרצה.' : 'שגיאה לא ידועה');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openStudent = async (sub: SubmissionSummary) => {
    setSelectedStudent(sub);
    setLoadingRefs(true);
    try {
      const refs = await fetchStudentReflectionsForAdmin(sub.ownerId);
      setStudentReflections(refs);
    } catch {
      setStudentReflections([]);
    } finally {
      setLoadingRefs(false);
    }
  };

  const filtered = submissions.filter((s) =>
    s.displayName.toLowerCase().includes(search.trim().toLowerCase()) ||
    s.latestReflection.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const totalCompletedGate = submissions.filter((s) => s.gateUnlocked).length;
  const totalReflections = submissions.reduce((sum, s) => sum + s.reflectionCount, 0);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(submissions, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'temple_escape_room_submissions.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="לוח מרצה — מעקב ענן"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/78"
    >
      <div className="hud-surface-strong max-w-4xl w-full rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden text-right">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b hairline-divider">
          <div>
            <p className="text-xs text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>לוח מרצה ומעקב התקדמות בענן</span>
            </p>
            <h2 className="font-display text-2xl font-bold text-[#f8f3e8]">
              תמונת מצב כיתתית (Firebase Firestore)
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

        <div className="flex-1 overflow-y-auto subtle-scroll p-6 space-y-5">
          {!user ? (
            <div className="text-center py-12 space-y-4">
              <p className="text-sm text-stone-300">
                כדי לגשת ללוח המרצה ולצפות בהגשות סטודנטים מכל מכשיר, יש להתחבר עם חשבון Google
                מורשה.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                התחברות עם Google
              </button>
            </div>
          ) : !isAdmin ? (
            <div className="text-center py-12 space-y-2">
              <p className="text-sm text-stone-200 font-semibold">
                גישה מוגבלת למרצה / מנהל מאומת בלבד
              </p>
              <p className="text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
                החשבון המחובר ({user.email}) מוגדר כחשבון לומד/ת. כל ההתקדמות והרפלקציות האישיות
                שלכם נשמרות באופן מאובטח בענן ונגישות דרך כפתור "יומן".
              </p>
            </div>
          ) : (
            <>
              {/* KPI row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-slate-900/70 border hairline-divider p-4">
                  <div className="text-xs text-stone-400">לומדים מסונכרנים</div>
                  <div className="text-2xl font-bold text-stone-100 mt-1 tabular-nums">
                    {submissions.length}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border hairline-divider p-4">
                  <div className="text-xs text-stone-400">פתחו שער אינטגרציה</div>
                  <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">
                    {totalCompletedGate}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border hairline-divider p-4">
                  <div className="text-xs text-stone-400">סה"כ רפלקציות</div>
                  <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                    {totalReflections}
                  </div>
                </div>
              </div>

              {/* Search & actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="חיפוש לפי שם לומד או מילה מתוך תובנה..."
                  className="flex-1 min-w-[200px] rounded-xl bg-slate-950/80 border hairline-divider px-3.5 py-2 text-xs text-stone-100"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border hairline-divider hover:bg-white/10 text-xs text-stone-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>רענון</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportJSON}
                    disabled={submissions.length === 0}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ייצוא JSON</span>
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 p-3 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Split view: table + selected student detail */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border hairline-divider rounded-xl overflow-hidden">
                  <table className="w-full text-right text-xs border-collapse">
                    <thead className="bg-slate-900/90 text-stone-300">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">שם לומד/ת</th>
                        <th className="py-2.5 px-3 font-semibold">טבעות</th>
                        <th className="py-2.5 px-3 font-semibold">חידות</th>
                        <th className="py-2.5 px-3 font-semibold">רפלקציות</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {loading ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-stone-400">
                            טוען נתונים מ־Firestore...
                          </td>
                        </tr>
                      ) : filtered.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-stone-400">
                            אין הגשות להצגה כרגע.
                          </td>
                        </tr>
                      ) : (
                        filtered.map((s) => (
                          <tr
                            key={s.ownerId}
                            onClick={() => void openStudent(s)}
                            className={`cursor-pointer transition-colors ${
                              selectedStudent?.ownerId === s.ownerId
                                ? 'bg-amber-500/15'
                                : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-medium text-stone-100">
                              {s.displayName}
                              {s.gateUnlocked && (
                                <span className="text-[11px] text-emerald-300 mr-1.5">· הושלם</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums text-stone-300">
                              {s.completedStationsCount}/4
                            </td>
                            <td className="py-2.5 px-3 tabular-nums text-stone-300">
                              {s.riddlesSolvedCount}/8
                            </td>
                            <td className="py-2.5 px-3 tabular-nums text-amber-300">
                              {s.reflectionCount}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Selected learner reflections */}
                <div className="rounded-xl bg-slate-900/55 border hairline-divider p-4 space-y-3 min-h-[220px]">
                  {!selectedStudent ? (
                    <div className="h-full flex items-center justify-center text-xs text-stone-400 text-center py-8">
                      בחרו לומד/ת מהרשימה כדי לצפות ברשומות הרפלקציה המלאות
                    </div>
                  ) : (
                    <>
                      <div className="border-b hairline-divider pb-2">
                        <div className="font-semibold text-stone-100 text-sm">
                          {selectedStudent.displayName}
                        </div>
                        <div className="text-[11px] text-stone-400 tabular-nums">
                          {selectedStudent.completedStationsCount}/4 טבעות ·{' '}
                          {selectedStudent.riddlesSolvedCount}/8 חידות ·{' '}
                          {selectedStudent.gateUnlocked ? 'שער האינטגרציה נפתח' : 'בתהליך'}
                        </div>
                      </div>
                      {loadingRefs ? (
                        <div className="text-xs text-stone-400 py-4">טוען רשומות...</div>
                      ) : studentReflections.length === 0 ? (
                        <div className="text-xs text-stone-400 py-4">
                          לא נרשמו עדיין רפלקציות למשתמש זה.
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-[280px] overflow-y-auto subtle-scroll">
                          {studentReflections.map((ref) => (
                            <div
                              key={ref.id}
                              className="rounded-lg bg-slate-950/75 border hairline-divider p-3 space-y-1 text-xs"
                            >
                              <div className="flex justify-between gap-2 text-amber-300">
                                <span className="font-semibold">{ref.title}</span>
                                <span className="text-stone-500">{ref.tag}</span>
                              </div>
                              <p className="text-stone-200 leading-relaxed whitespace-pre-wrap">
                                {ref.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
