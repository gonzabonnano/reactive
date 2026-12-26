import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocurrió un error inesperado al renderizar la aplicación.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F8] px-6">
          <div className="max-w-md w-full bg-white border border-neutral-200 p-8 text-center">
            <h1 className="font-sheet italic text-3xl font-extrabold uppercase tracking-tight text-[#111315]">
              Reactive Training Club
            </h1>
            <p className="mt-3 text-sm text-neutral-600">
              No pudimos cargar esta vista correctamente. Recargá la página para continuar.
            </p>
            <p className="mt-2 text-xs font-mono text-neutral-400 break-words">
              {this.state.message.slice(0, 180)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 bg-[#111315] text-white text-sm font-medium hover:bg-neutral-800 transition-colors"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
