import type { ReflectionEntry } from '../types';

interface PrintableJournalProps {
  learnerName: string;
  completedStationsCount: number;
  riddlesSolvedCount: number;
  gateUnlocked: boolean;
  entries: ReflectionEntry[];
}

export function PrintableJournal({
  learnerName,
  completedStationsCount,
  riddlesSolvedCount,
  gateUnlocked,
  entries,
}: PrintableJournalProps) {
  return (
    <div className="print-only hidden p-8 text-right text-slate-900 bg-white" dir="rtl">
      <h1 style={{ fontSize: '26px', fontWeight: 700, marginBottom: '4px' }}>
        יומן רפלקציה — מכל קצוות הלב אל ההר
      </h1>
      <p style={{ fontSize: '13px', color: '#475569', marginBottom: '16px' }}>
        בית המקדש ואבני החושן בלמידה מעוגנת גוף · שם הלומד/ת: {learnerName || 'אורח/ת'} · טבעות:{' '}
        {completedStationsCount}/4 · חידות: {riddlesSolvedCount}/8 · צופן 4ס2מ:{' '}
        {gateUnlocked ? 'הושלם' : 'טרם נפתח'}
      </p>
      <hr style={{ borderColor: '#cbd5e1', marginBottom: '20px' }} />
      {entries.length === 0 ? (
        <p style={{ fontSize: '14px', color: '#64748b' }}>לא נרשמו רשומות עדיין.</p>
      ) : (
        entries.map((entry) => (
          <div
            key={entry.id}
            style={{
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '12px',
              marginBottom: '12px',
              pageBreakInside: 'avoid',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '4px' }}>
              {entry.title} — {entry.tag}{' '}
              <span style={{ color: '#64748b', fontWeight: 400, fontSize: '11px' }}>
                ({new Date(entry.createdAtMs).toLocaleString('he-IL')})
              </span>
            </div>
            <p style={{ fontSize: '13px', margin: 0, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
              {entry.text}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
