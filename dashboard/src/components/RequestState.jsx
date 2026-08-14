export function LoadError({ error, onRetry, title = 'Не удалось загрузить данные' }) {
  return (
    <section className="manager-card rounded-lg p-5" role="alert">
      <h2 className="font-display text-xl font-semibold text-crust">{title}</h2>
      <p className="mt-1 text-sm text-rye">{error?.message || 'Проверьте подключение и повторите попытку.'}</p>
      {onRetry && <button type="button" onClick={onRetry} className="manager-action mt-4 min-h-10 rounded-lg bg-crust px-4 py-2 text-sm font-bold text-egg hover:bg-bark">Повторить</button>}
    </section>
  );
}

export function LoadingState() {
  return <div className="manager-panel rounded-lg px-4 py-3 text-sm font-semibold text-rye">Загрузка данных…</div>;
}
