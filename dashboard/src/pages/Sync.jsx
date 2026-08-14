import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';

export default function SyncPage() {
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery({
    queryKey: ['sync-status'],
    queryFn: api.sync.status
  });

  const syncMutation = useMutation({
    mutationFn: () => api.sync.run(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sync-status'] })
  });

  if (isLoading) return <p className="text-gray-400">Загрузка...</p>;

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Синхронизация с 1С</h2>

      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
        <div className="mb-4">
          <p className="text-sm text-gray-500">Последняя синхронизация</p>
          {status?.lastSync ? (
            <>
              <p className="font-medium">{new Date(status.lastSync.syncedAt).toLocaleString('ru-RU')}</p>
              <p className="text-sm text-gray-500">Тип: {status.lastSync.type} | Статус: {status.lastSync.status}</p>
            </>
          ) : (
            <p className="text-gray-400">Синхронизаций не было</p>
          )}
        </div>

        <button
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending || status?.isRunning || !status?.isConfigured}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium disabled:opacity-50 hover:bg-blue-700 transition"
        >
          {syncMutation.isPending ? 'Синхронизация...' : status?.isConfigured ? 'Запустить синхронизацию' : 'Автосинхронизация не настроена'}
        </button>

        {!status?.isConfigured && <p className="mt-3 text-sm text-amber-700">Автоматический обмен с 1С отключён, чтобы система не имитировала успешную синхронизацию. Пока используйте импорт файлов.</p>}

        {syncMutation.data && (
          <div className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg text-sm">
            Синхронизация выполнена: {syncMutation.data.prices} цен
          </div>
        )}

        {syncMutation.isError && (
          <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
            Ошибка синхронизации
          </div>
        )}
      </div>
    </div>
  );
}
