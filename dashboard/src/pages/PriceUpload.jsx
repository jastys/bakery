import { useState, useRef, useCallback } from 'react';
import { getToken } from '../api/client';

export default function PriceUploadPage() {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragIn = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  }, []);

  const handleDragOut = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) {
      const ext = dropped.name.split('.').pop().toLowerCase();
      if (ext === 'xls' || ext === 'xlsx') {
        setFile(dropped);
        setResult(null);
        setError(null);
      }
    }
  }, []);

  const handleFileSelect = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setResult(null);
      setError(null);
    }
  };

  const handleUpload = async (dryRun = false) => {
    if (!file) return;
    setUploading(true);
    setResult(null);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('dryRun', String(dryRun));
      const res = await fetch('/api/manager/upload/prices', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getToken()}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки');
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const clearFile = () => {
    setFile(null);
    setResult(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div>
      <div className="mb-5">
        <h2 className="font-display text-2xl font-semibold text-crust">Загрузка цен</h2>
        <p className="mt-0.5 text-sm text-rye">Ежедневная выгрузка индивидуальных цен из 1С</p>
      </div>

      <div className="rounded-2xl border border-wheat-deep bg-flour p-6">
        <input
          ref={fileRef}
          type="file"
          accept=".xls,.xlsx"
          onChange={handleFileSelect}
          className="hidden"
        />

        <div
          onDragEnter={handleDragIn}
          onDragLeave={handleDragOut}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 transition ${
            dragging
              ? 'border-golden bg-golden/10'
              : 'border-wheat-deep bg-wheat/30 hover:border-golden/50 hover:bg-wheat/50'
          }`}
        >
          {file ? (
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-golden/15 text-golden-deep">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                  <path d="M14 2v6h6" />
                </svg>
              </div>
              <span className="font-display font-semibold text-crust">{file.name}</span>
              <span className="text-sm text-rye">{(file.size / 1024).toFixed(1)} КБ</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-golden/15 text-golden-deep">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              <span className="font-display font-semibold text-crust">Перетащите файл сюда</span>
              <span className="text-sm text-rye">или нажмите для выбора .xls / .xlsx</span>
            </div>
          )}
        </div>

        {file && (
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={() => handleUpload(true)}
              disabled={uploading}
              className="rounded-xl border border-golden-deep px-6 py-2.5 font-bold text-golden-deep transition active:scale-[0.98] disabled:opacity-60"
            >
              {uploading ? 'Проверка…' : 'Проверить файл'}
            </button>
            <button
              onClick={() => handleUpload(false)}
              disabled={uploading}
              className="rounded-xl bg-golden px-6 py-2.5 font-bold text-crust transition active:scale-[0.98] disabled:opacity-60"
            >
              Применить цены
            </button>
            <button
              onClick={clearFile}
              disabled={uploading}
              className="rounded-xl border border-wheat-deep px-4 py-2.5 font-semibold text-bark transition hover:bg-wheat disabled:opacity-50"
            >
              Отмена
            </button>
          </div>
        )}

        {result && (
          <div className="mt-5 rounded-2xl border border-fresh/30 bg-fresh/5 p-5">
            <h3 className="font-display text-lg font-semibold text-fresh">{result.preview ? 'Проверка завершена: база не изменена' : 'Загрузка завершена'}</h3>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
              <Stat label="Товарных строк" value={result.rows ?? 0} />
              <Stat label="Категорий цен" value={result.priceTypes ?? 0} />
              <Stat label="Цен загружено" value={result.processed ?? 0} />
              <Stat label="Обновлено" value={result.updated ?? 0} />
              <Stat label="Новых цен" value={result.created ?? 0} />
              <Stat label="Новых категорий" value={result.newClients ?? 0} />
              <Stat label="Нулевых цен" value={result.zeroPrices ?? 0} />
              <Stat label="Нет в номенклатуре" value={result.missingProducts ?? 0} />
            </div>
            {(result.deletedZeroPrices > 0 || result.skippedRows > 0) && (
              <p className="mt-3 text-sm text-rye">
                Удалено старых цен по нулевым значениям: {result.deletedZeroPrices ?? 0}. Пропущено служебных строк: {result.skippedRows ?? 0}.
              </p>
            )}
            {result.errors && result.errors.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-ember">Показать ошибки ({result.errors.length})</summary>
                <ul className="mt-2 max-h-48 space-y-1 overflow-auto rounded-xl bg-flour p-3 text-sm text-bark">
                  {result.errors.map((e, i) => <li key={i}>{e.productCode}: {e.message}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-2xl border border-ember/30 bg-ember/5 p-4">
            <p className="font-semibold text-ember">Ошибка загрузки</p>
            <p className="mt-1 text-sm text-bark">{error}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-flour p-3">
      <p className="text-sm text-rye">{label}</p>
      <p className="font-display text-xl font-semibold text-crust">{value}</p>
    </div>
  );
}
