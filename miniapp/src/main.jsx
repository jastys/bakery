import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

try {
  if (window.WebApp?.ready) {
    window.WebApp.ready();
  }
} catch (error) {
  console.warn('MAX init skipped:', error);
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Miniapp render error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-wheat px-5 text-crust">
          <div className="max-w-md rounded-2xl border border-wheat-deep bg-flour p-5 shadow-xl shadow-crust/10">
            <h1 className="font-display text-xl font-semibold">Не удалось открыть витрину</h1>
            <p className="mt-2 text-sm text-rye">Обновите страницу. Если ошибка повторится, пришлите этот текст разработчику.</p>
            <pre className="mt-4 max-h-48 overflow-auto rounded-xl bg-wheat-deep/60 p-3 text-xs text-bark">
              {this.state.error.message || String(this.state.error)}
            </pre>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
