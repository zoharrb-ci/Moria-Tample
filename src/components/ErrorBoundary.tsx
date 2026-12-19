import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'אירעה שגיאה בלתי צפויה' };
  }

  public componentDidCatch(error: Error): void {
    console.error('Application Error:', error);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="fixed inset-0 bg-[#0d1421] text-[#f5f0e6] flex items-center justify-center p-6"
        >
          <div className="hud-surface-strong max-w-md w-full rounded-2xl p-6 text-right space-y-4">
            <h1 className="font-display text-2xl font-bold text-amber-300">
              תקלה זמנית בטעינת המרחב
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">
              ניתן לרענן את הדף כדי לשחזר את החוויה התלת־ממדית ואת ההתקדמות השמורה.
            </p>
            <div className="text-xs text-stone-400 break-words bg-black/30 rounded-lg p-3">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              טעינה מחדש
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
