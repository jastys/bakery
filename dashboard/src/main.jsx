import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Dashboard render error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-stone-100 px-5 text-stone-900">
          <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl shadow-stone-900/10">
            <h1 className="text-xl font-semibold">Не удалось открыть админку</h1>
            <p className="mt-2 text-sm text-stone-600">Обновите страницу. Если ошибка повторится, пришлите этот текст разработчику.</p>
            <pre className="mt-4 max-h-48 overflow-auto rounded-xl bg-stone-100 p-3 text-xs text-stone-700">
              {this.state.error.message || String(this.state.error)}
            </pre>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
const root = rootElement.__bakeryDashboardRoot || createRoot(rootElement);
rootElement.__bakeryDashboardRoot = root;

root.render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
