import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Ocurrió un error inesperado.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#182b20] p-6 text-[#f6efe4]">
          <div className="hud-surface-warm max-w-md w-full rounded-2xl p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[#f4c15d] mb-2">Algo salió mal</h1>
            <p className="text-sm text-[#e5dbc8] mb-5 break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#4f8f54] hover:bg-[#5ca562] text-sm font-semibold text-white transition"
            >
              Recargar juego
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
