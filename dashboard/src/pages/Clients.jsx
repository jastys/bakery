import { Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  FileSpreadsheet,
  Link2,
  MapPin,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { api } from '../api/client';
import { LoadError, LoadingState } from '../components/RequestState';
import { useManagerSession } from '../hooks/useManagerSession';

const statusMeta = {
  active: { label: 'Активна', cls: 'bg-fresh/15 text-fresh' },
  pending: { label: 'Ожидает', cls: 'bg-egg/55 text-golden-deep' },
  rejected: { label: 'Отклонена', cls: 'bg-ember/15 text-ember' }
};

const roleLabels = {
  owner: 'Владелец',
  operator: 'Оператор',
  viewer: 'Просмотр'
};

const inputCls = 'w-full rounded-lg border border-wheat-deep bg-flour px-3 py-2.5 text-sm text-crust outline-none transition focus:border-golden focus:ring-2 focus:ring-golden/20';
const labelCls = 'block text-xs font-bold uppercase text-rye';

export default function OrganizationsPage() {
  const queryClient = useQueryClient();
  const { data: session } = useManagerSession();
  const hasFullAccess = session?.role === 'admin';
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [createForm, setCreateForm] = useState(emptyOrganization());
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importOptions, setImportOptions] = useState({ managerId: '', priceTemplateId: '' });
  const [importPreview, setImportPreview] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [actionError, setActionError] = useState('');

  const clientsQuery = useQuery({
    queryKey: ['manager-clients'],
    queryFn: api.clients.list,
    refetchInterval: 10_000
  });
  const templatesQuery = useQuery({ queryKey: ['price-templates'], queryFn: api.clients.priceTemplates });
  const managersQuery = useQuery({
    queryKey: ['managers'],
    queryFn: api.managers.list,
    enabled: hasFullAccess
  });

  const clients = useMemo(() => clientsQuery.data || [], [clientsQuery.data]);
  const templates = templatesQuery.data || [];
  const managers = managersQuery.data || [];
  const selected = clients.find((client) => client.id === selectedId) || null;
  const pending = clients.filter((client) => client.status === 'pending');

  const visibleClients = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru');
    return clients
      .filter((client) => client.status !== 'pending')
      .filter((client) => !query
        || client.name.toLocaleLowerCase('ru').includes(query)
        || String(client.inn || '').includes(query)
        || client.manager?.name?.toLocaleLowerCase('ru').includes(query));
  }, [clients, search]);

  const refreshOrganizations = () => queryClient.invalidateQueries({ queryKey: ['manager-clients'] });

  const createOrganization = useMutation({
    mutationFn: api.clients.create,
    onSuccess: (organization) => {
      setCreateForm(emptyOrganization());
      setCreateOpen(false);
      setActionError('');
      refreshOrganizations();
      setSelectedId(organization.id);
    },
    onError: (error) => setActionError(error.message || 'Не удалось создать организацию')
  });

  const updateOrganization = useMutation({
    mutationFn: ({ id, data }) => api.clients.update(id, data),
    onSuccess: () => {
      setActionError('');
      refreshOrganizations();
    },
    onError: (error) => setActionError(error.message || 'Не удалось обновить организацию')
  });

  const importClients = useMutation({
    mutationFn: ({ dryRun }) => api.clients.importList(importFile, { ...importOptions, dryRun }),
    onSuccess: (result) => {
      setActionError('');
      if (result.preview) {
        setImportPreview(result);
        setImportResult(null);
      } else {
        setImportPreview(null);
        setImportResult(result);
        setImportFile(null);
        refreshOrganizations();
      }
    },
    onError: (error) => setActionError(error.message || 'Не удалось импортировать список клиентов')
  });

  if (clientsQuery.isLoading) return <LoadingState />;
  if (clientsQuery.error) return <LoadError error={clientsQuery.error} onRetry={clientsQuery.refetch} />;

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-crust">Организации</h2>
          <p className="mt-1 text-sm text-rye">Места, сотрудники, цены и приглашения собраны в одном разделе.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setImportOpen((value) => !value);
              setCreateOpen(false);
              setActionError('');
            }}
            className="manager-action flex min-h-11 items-center gap-2 rounded-lg border border-wheat-deep bg-flour px-4 py-2 text-sm font-bold text-crust hover:bg-wheat"
          >
            {importOpen ? <X size={18} /> : <FileSpreadsheet size={18} />}
            {importOpen ? 'Закрыть импорт' : 'Импорт из Excel'}
          </button>
          <button
            type="button"
            onClick={() => { setCreateOpen((value) => !value); setImportOpen(false); setActionError(''); }}
            className="manager-action flex min-h-11 items-center gap-2 rounded-lg bg-crust px-4 py-2 text-sm font-bold text-egg hover:bg-bark"
          >
            {createOpen ? <X size={18} /> : <Plus size={18} />}
            {createOpen ? 'Закрыть' : 'Добавить организацию'}
          </button>
        </div>
      </div>

      {importOpen && (
        <section className="mt-4 border-y border-wheat-deep bg-flour/65 px-4 py-5">
          <div className="flex items-center gap-2 text-crust">
            <FileSpreadsheet size={20} />
            <h3 className="font-display text-lg font-semibold">Импорт списка контрагентов</h3>
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(260px,1fr)_240px_240px]">
            <Field label="Файл XLS или XLSX" required>
              <input
                type="file"
                accept=".xls,.xlsx"
                onChange={(event) => {
                  setImportFile(event.target.files?.[0] || null);
                  setImportPreview(null);
                  setImportResult(null);
                }}
                className={`${inputCls} file:mr-3 file:rounded-md file:border-0 file:bg-wheat file:px-3 file:py-1.5 file:font-semibold file:text-crust`}
              />
            </Field>
            <Field label="Ценовая группа">
              <select
                value={importOptions.priceTemplateId}
                onChange={(event) => { setImportOptions((value) => ({ ...value, priceTemplateId: event.target.value })); setImportPreview(null); }}
                className={inputCls}
              >
                <option value="">Назначить позже</option>
                {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </Field>
            {hasFullAccess && (
              <Field label="Ответственный менеджер">
                <select
                  value={importOptions.managerId}
                  onChange={(event) => { setImportOptions((value) => ({ ...value, managerId: event.target.value })); setImportPreview(null); }}
                  className={inputCls}
                >
                  <option value="">Не назначен</option>
                  {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
                </select>
              </Field>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => importClients.mutate({ dryRun: true })}
              disabled={!importFile || importClients.isPending}
              className="manager-action flex min-h-11 items-center gap-2 rounded-lg border border-crust px-4 py-2 text-sm font-bold text-crust disabled:opacity-50"
            >
              <FileSpreadsheet size={18} />
              Проверить файл
            </button>
            {importPreview && (
              <button
                type="button"
                onClick={() => importClients.mutate({ dryRun: false })}
                disabled={importClients.isPending}
                className="manager-action flex min-h-11 items-center gap-2 rounded-lg bg-fresh px-4 py-2 text-sm font-bold text-flour disabled:opacity-50"
              >
                <Upload size={18} />
                Импортировать
              </button>
            )}
            {importClients.isPending && <span className="text-sm font-semibold text-rye">Обрабатываем файл…</span>}
          </div>

          {importPreview && (
            <div className="mt-4 grid gap-3 border-y border-wheat-deep py-4 sm:grid-cols-2 lg:grid-cols-5">
              <ImportStat label="Организаций" value={importPreview.organizations} detail={`${importPreview.organizationsToCreate} новых, ${importPreview.organizationsToUpdate} обновятся`} />
              <ImportStat label="Мест" value={importPreview.places} detail={`${importPreview.placesToCreate} новых, ${importPreview.placesToUpdate} обновятся`} />
              <ImportStat label="Без адреса" value={importPreview.placesWithoutAddress} detail="помечены для заполнения" warning={importPreview.placesWithoutAddress > 0} />
              <ImportStat label="Без ИНН" value={importPreview.organizationsWithoutInn} detail="можно заполнить позднее" warning={importPreview.organizationsWithoutInn > 0} />
              <ImportStat label="Пропущено групп" value={importPreview.skippedEmptyGroups} detail="в них не было контрагентов" />
            </div>
          )}
          {importResult && (
            <p className="mt-4 rounded-lg bg-fresh/10 px-3 py-3 text-sm font-semibold text-fresh">
              Импорт завершён: создано {importResult.organizationsCreated} организаций и {importResult.placesCreated} мест, обновлено {importResult.organizationsUpdated} организаций и {importResult.placesUpdated} мест{importResult.placesRemoved ? `, удалено устаревших мест: ${importResult.placesRemoved}` : ''}.
            </p>
          )}
          {actionError && <ErrorMessage className="mt-3">{actionError}</ErrorMessage>}
        </section>
      )}

      {createOpen && (
        <section className="mt-4 border-y border-wheat-deep bg-flour/65 px-4 py-5">
          <div className="flex items-center gap-2 text-crust">
            <Building2 size={20} />
            <h3 className="font-display text-lg font-semibold">Новая организация</h3>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Название" required>
              <input
                value={createForm.name}
                onChange={(event) => setCreateForm((form) => ({ ...form, name: event.target.value }))}
                className={inputCls}
                placeholder="ООО «Название»"
              />
            </Field>
            <Field label="ИНН">
              <input
                value={createForm.inn}
                onChange={(event) => setCreateForm((form) => ({ ...form, inn: event.target.value.replace(/\D/g, '').slice(0, 12) }))}
                className={inputCls}
                inputMode="numeric"
                placeholder="10 или 12 цифр"
              />
            </Field>
            <Field label="Ценовая группа">
              <select
                value={createForm.priceTemplateId}
                onChange={(event) => setCreateForm((form) => ({ ...form, priceTemplateId: event.target.value }))}
                className={inputCls}
              >
                <option value="">Назначить позже</option>
                {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </Field>
            {hasFullAccess && (
              <Field label="Ответственный менеджер">
                <select
                  value={createForm.managerId}
                  onChange={(event) => setCreateForm((form) => ({ ...form, managerId: event.target.value }))}
                  className={inputCls}
                >
                  <option value="">Не назначен</option>
                  {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
                </select>
              </Field>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-end">
            <Field label="Комментарий" className="flex-1">
              <input
                value={createForm.description}
                onChange={(event) => setCreateForm((form) => ({ ...form, description: event.target.value }))}
                className={inputCls}
                placeholder="Условия работы или примечание"
              />
            </Field>
            <button
              type="button"
              onClick={() => createOrganization.mutate(createForm)}
              disabled={!createForm.name.trim() || createOrganization.isPending}
              className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-lg bg-fresh px-5 py-2 text-sm font-bold text-flour disabled:opacity-50"
            >
              <Check size={18} />
              {createOrganization.isPending ? 'Создаём…' : 'Создать'}
            </button>
          </div>
          {actionError && <ErrorMessage className="mt-3">{actionError}</ErrorMessage>}
        </section>
      )}

      {pending.length > 0 && (
        <section className="mt-5 border-y border-egg bg-egg/15 py-4">
          <div className="flex items-center justify-between gap-3 px-4">
            <h3 className="font-display text-lg font-semibold text-crust">Заявки на подключение</h3>
            <span className="rounded-full bg-ember px-2 py-0.5 text-xs font-bold text-flour">{pending.length}</span>
          </div>
          <div className="mt-3 divide-y divide-wheat-deep">
            {pending.map((client) => (
              <div key={client.id} className="grid gap-3 px-4 py-3 lg:grid-cols-[minmax(220px,1fr)_220px_auto] lg:items-center">
                <div>
                  <p className="font-semibold text-crust">{client.name}</p>
                  <p className="text-sm text-rye">{client.inn ? `ИНН ${client.inn}` : 'ИНН не указан'}{client.description ? ` · ${client.description}` : ''}</p>
                </div>
                <select
                  value={client.priceTemplateId || ''}
                  onChange={(event) => updateOrganization.mutate({ id: client.id, data: { priceTemplateId: event.target.value || null } })}
                  className={inputCls}
                >
                  <option value="">Выберите ценовую группу</option>
                  {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
                </select>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateOrganization.mutate({ id: client.id, data: { status: 'active' } })}
                    className="manager-action min-h-11 rounded-lg bg-fresh px-4 py-2 text-sm font-bold text-flour"
                  >
                    Подтвердить
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrganization.mutate({ id: client.id, data: { status: 'rejected' } })}
                    className="manager-action min-h-11 rounded-lg border border-ember/30 px-4 py-2 text-sm font-bold text-ember"
                  >
                    Отклонить
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-rye" size={18} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${inputCls} pl-10`}
            placeholder="Название, ИНН или менеджер"
          />
        </label>
        <p className="text-sm font-semibold text-rye">Организаций: {visibleClients.length}</p>
      </div>

      <div className="mt-3 hidden overflow-x-auto border-y border-wheat-deep bg-flour/75 md:block">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-wheat/65 text-left text-bark">
            <tr>
              <th className="px-4 py-3 font-semibold">Организация</th>
              <th className="px-4 py-3 font-semibold">Ценовая группа</th>
              <th className="px-4 py-3 font-semibold">Менеджер</th>
              <th className="px-4 py-3 text-center font-semibold">Места</th>
              <th className="px-4 py-3 text-center font-semibold">Сотрудники</th>
              <th className="px-4 py-3 text-center font-semibold">Заказы</th>
              <th className="px-4 py-3 font-semibold">Статус</th>
              <th className="w-14 px-3 py-3"><span className="sr-only">Управление</span></th>
            </tr>
          </thead>
          <tbody>
            {visibleClients.map((client) => {
              const expanded = selectedId === client.id;
              const meta = statusMeta[client.status] || statusMeta.active;
              return (
                <Fragment key={client.id}>
                <tr className={`border-t border-wheat-deep/70 ${expanded ? 'bg-golden/10' : 'hover:bg-wheat/35'}`}>
                  <td className="px-4 py-3">
                    <p className="font-display font-semibold text-crust">{client.name}</p>
                    <p className="text-xs text-rye">{client.inn ? `ИНН ${client.inn}` : 'Без ИНН'}</p>
                  </td>
                  <td className="px-4 py-3 text-bark">{client.priceTemplate?.name || <span className="text-ember">Не назначена</span>}</td>
                  <td className="px-4 py-3 text-bark">{client.manager?.name || 'Не назначен'}</td>
                  <td className="px-4 py-3 text-center font-semibold text-crust">{client._count?.deliveryAddresses || 0}</td>
                  <td className="px-4 py-3 text-center font-semibold text-crust">{client._count?.users || 0}</td>
                  <td className="px-4 py-3 text-center font-semibold text-crust">{client._count?.orders || 0}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${meta.cls}`}>{meta.label}</span></td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => { setSelectedId(expanded ? null : client.id); setActionError(''); }}
                      className="manager-action flex h-10 w-10 items-center justify-center rounded-lg text-bark hover:bg-wheat"
                      title={expanded ? 'Закрыть управление' : 'Управлять организацией'}
                    >
                      {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </button>
                  </td>
                </tr>
                {expanded && (
                  <tr className="border-t border-wheat-deep/70">
                    <td colSpan={8} className="p-0">
                      <OrganizationWorkspace
                        organization={client}
                        templates={templates}
                        managers={managers}
                        isAdmin={hasFullAccess}
                        onClose={() => setSelectedId(null)}
                        onOrganizationChange={refreshOrganizations}
                        onOrganizationDeleted={() => { setSelectedId(null); refreshOrganizations(); }}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
            {visibleClients.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-rye">Организации не найдены</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 divide-y divide-wheat-deep border-y border-wheat-deep bg-flour/75 md:hidden">
        {visibleClients.map((client) => {
          const expanded = selectedId === client.id;
          const meta = statusMeta[client.status] || statusMeta.active;
          return (
            <div key={client.id} className={expanded ? 'bg-golden/10' : ''}>
              <button
                type="button"
                onClick={() => { setSelectedId(expanded ? null : client.id); setActionError(''); }}
                className="manager-action w-full px-3 py-4 text-left"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-display font-semibold text-crust">{client.name}</span>
                    <span className="mt-0.5 block text-xs text-rye">{client.inn ? `ИНН ${client.inn}` : 'Без ИНН'}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2 py-1 text-xs font-bold ${meta.cls}`}>{meta.label}</span>
                    {expanded ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                  </span>
                </span>
                <span className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <span><strong className="block text-base text-crust">{client._count?.deliveryAddresses || 0}</strong><span className="text-rye">точек</span></span>
                  <span><strong className="block text-base text-crust">{client._count?.users || 0}</strong><span className="text-rye">сотрудников</span></span>
                  <span><strong className="block text-base text-crust">{client._count?.orders || 0}</strong><span className="text-rye">заказов</span></span>
                </span>
                <span className="mt-3 block truncate text-sm text-bark">{client.priceTemplate?.name || 'Ценовая группа не назначена'}</span>
              </button>
            </div>
          );
        })}
        {visibleClients.length === 0 && <EmptyLine>Организации не найдены</EmptyLine>}
      </div>

      {selected && (
        <div className="md:hidden">
          <OrganizationWorkspace
            key={selected.id}
            organization={selected}
            templates={templates}
            managers={managers}
            isAdmin={hasFullAccess}
            onClose={() => setSelectedId(null)}
            onOrganizationChange={refreshOrganizations}
            onOrganizationDeleted={() => { setSelectedId(null); refreshOrganizations(); }}
          />
        </div>
      )}
    </div>
  );
}

function OrganizationWorkspace({ organization, templates, managers, isAdmin, onClose, onOrganizationChange, onOrganizationDeleted }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('points');
  const [error, setError] = useState('');
  const [inviteResult, setInviteResult] = useState(null);
  const [addressForm, setAddressForm] = useState({ name: '', address: '' });
  const [placeSearch, setPlaceSearch] = useState('');
  const [inviteForm, setInviteForm] = useState({ role: 'owner', deliveryAddressId: '', expiresInHours: '72' });
  const [organizationForm, setOrganizationForm] = useState({
    name: organization.name || '',
    inn: organization.inn || '',
    description: organization.description || '',
    managerId: organization.managerId || '',
    priceTemplateId: organization.priceTemplateId || '',
    status: organization.status || 'active'
  });

  const addressesQuery = useQuery({
    queryKey: ['client-addresses', organization.id],
    queryFn: () => api.clients.addresses(organization.id)
  });
  const usersQuery = useQuery({
    queryKey: ['client-users', organization.id],
    queryFn: () => api.clients.users(organization.id),
    refetchInterval: tab === 'users' ? 5_000 : false
  });
  const invitesQuery = useQuery({
    queryKey: ['client-invites', organization.id],
    queryFn: () => api.clients.invites(organization.id),
    refetchInterval: tab === 'invites' ? 5_000 : false
  });

  const addresses = useMemo(() => addressesQuery.data || [], [addressesQuery.data]);
  const users = usersQuery.data || [];
  const invites = invitesQuery.data || [];
  const visibleAddresses = useMemo(() => {
    const query = placeSearch.trim().toLocaleLowerCase('ru-RU');
    if (!query) return addresses;
    return addresses.filter((address) => (
      address.name.toLocaleLowerCase('ru-RU').includes(query)
      || address.address.toLocaleLowerCase('ru-RU').includes(query)
      || String(address.externalId || '').includes(query)
    ));
  }, [addresses, placeSearch]);

  const invalidateDetails = () => {
    queryClient.invalidateQueries({ queryKey: ['client-addresses', organization.id] });
    queryClient.invalidateQueries({ queryKey: ['client-users', organization.id] });
    queryClient.invalidateQueries({ queryKey: ['client-invites', organization.id] });
    onOrganizationChange();
  };

  const updateOrganization = useMutation({
    mutationFn: (data) => api.clients.update(organization.id, data),
    onSuccess: () => { setError(''); onOrganizationChange(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const createAddress = useMutation({
    mutationFn: (data) => api.clients.createAddress(organization.id, data),
    onSuccess: () => { setAddressForm({ name: '', address: '' }); setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const updateAddress = useMutation({
    mutationFn: ({ id, data }) => api.clients.updateAddress(organization.id, id, data),
    onSuccess: () => { setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const deleteAddress = useMutation({
    mutationFn: (id) => api.clients.removeAddress(organization.id, id),
    onSuccess: () => { setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const updateUser = useMutation({
    mutationFn: ({ id, data }) => api.clients.updateUser(organization.id, id, data),
    onSuccess: () => { setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const deleteUser = useMutation({
    mutationFn: (id) => api.clients.removeUser(organization.id, id),
    onSuccess: () => { setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const createInvite = useMutation({
    mutationFn: (data) => api.clients.createInvite(organization.id, data),
    onSuccess: (result) => {
      setInviteResult(result);
      setError('');
      setTab('invites');
      invalidateDetails();
    },
    onError: (mutationError) => setError(mutationError.message)
  });
  const revokeInvite = useMutation({
    mutationFn: (id) => api.clients.revokeInvite(organization.id, id),
    onSuccess: () => { setError(''); invalidateDetails(); },
    onError: (mutationError) => setError(mutationError.message)
  });
  const deleteOrganization = useMutation({
    mutationFn: () => api.clients.remove(organization.id),
    onSuccess: () => {
      setError('');
      onOrganizationDeleted();
    },
    onError: (mutationError) => setError(mutationError.message)
  });

  const tabs = [
    { id: 'settings', label: 'Настройки', Icon: Settings2 },
    { id: 'points', label: `Места ${addresses.length}`, Icon: MapPin },
    { id: 'users', label: `Сотрудники ${users.length}`, Icon: Users },
    { id: 'invites', label: 'Приглашения', Icon: Link2 }
  ];

  return (
    <section className="mt-5 border-y-2 border-crust/20 bg-flour/80">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-wheat-deep px-4 py-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase text-rye">Управление организацией</p>
          <h3 className="truncate font-display text-xl font-semibold text-crust">{organization.name}</h3>
        </div>
        <button type="button" onClick={onClose} className="manager-action flex h-10 w-10 items-center justify-center rounded-lg text-bark hover:bg-wheat" title="Закрыть">
          <X size={20} />
        </button>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-wheat-deep px-3 pt-2">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setError(''); }}
            className={`manager-action flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-bold ${
              tab === id ? 'border-golden text-crust' : 'border-transparent text-rye hover:text-crust'
            }`}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorMessage className="mx-4 mt-4">{error}</ErrorMessage>}

      {tab === 'settings' && (
        <div className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <Field label="Название" required>
              <input value={organizationForm.name} onChange={(event) => setOrganizationForm((form) => ({ ...form, name: event.target.value }))} className={inputCls} />
            </Field>
            <Field label="ИНН">
              <input
                value={organizationForm.inn}
                onChange={(event) => setOrganizationForm((form) => ({ ...form, inn: event.target.value.replace(/\D/g, '').slice(0, 12) }))}
                className={inputCls}
                inputMode="numeric"
              />
            </Field>
            <Field label="Ценовая группа">
              <select value={organizationForm.priceTemplateId} onChange={(event) => setOrganizationForm((form) => ({ ...form, priceTemplateId: event.target.value }))} className={inputCls}>
                <option value="">Не назначена</option>
                {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </Field>
            {isAdmin && (
              <Field label="Ответственный менеджер">
                <select value={organizationForm.managerId} onChange={(event) => setOrganizationForm((form) => ({ ...form, managerId: event.target.value }))} className={inputCls}>
                  <option value="">Не назначен</option>
                  {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Статус">
              <select value={organizationForm.status} onChange={(event) => setOrganizationForm((form) => ({ ...form, status: event.target.value }))} className={inputCls}>
                <option value="active">Активна</option>
                <option value="rejected">Отключена</option>
              </select>
            </Field>
            <Field label="Комментарий" className={isAdmin ? '' : 'md:col-span-2'}>
              <input value={organizationForm.description} onChange={(event) => setOrganizationForm((form) => ({ ...form, description: event.target.value }))} className={inputCls} />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => updateOrganization.mutate({
                ...organizationForm,
                managerId: organizationForm.managerId || null,
                priceTemplateId: organizationForm.priceTemplateId || null
              })}
              disabled={!organizationForm.name.trim() || updateOrganization.isPending}
              className="manager-action flex min-h-11 items-center gap-2 rounded-lg bg-crust px-5 py-2 text-sm font-bold text-egg disabled:opacity-50"
            >
              <Check size={18} />
              Сохранить
            </button>
          </div>
          {isAdmin && (
            <div className="mt-6 flex flex-col gap-3 border-t border-ember/25 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-ember">Удаление организации</p>
                <p className="mt-0.5 text-xs text-rye">Доступно только если у организации ещё нет заказов.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Удалить организацию «${organization.name}»? Это действие нельзя отменить.`)) {
                    deleteOrganization.mutate();
                  }
                }}
                disabled={deleteOrganization.isPending}
                className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-lg border border-ember/35 px-4 py-2 text-sm font-bold text-ember hover:bg-ember/10 disabled:opacity-50"
              >
                <Trash2 size={18} />
                Удалить
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'points' && (
        <div className="p-4">
          <div className="grid gap-3 lg:grid-cols-[180px_minmax(260px,1fr)_auto] lg:items-end">
            <Field label="Название места">
              <input value={addressForm.name} onChange={(event) => setAddressForm((form) => ({ ...form, name: event.target.value }))} className={inputCls} placeholder="Магазин №1" />
            </Field>
            <Field label="Адрес доставки">
              <input value={addressForm.address} onChange={(event) => setAddressForm((form) => ({ ...form, address: event.target.value }))} className={inputCls} placeholder="г. Мценск, ул. …" />
            </Field>
            <button
              type="button"
              onClick={() => createAddress.mutate(addressForm)}
              disabled={!addressForm.name.trim() || !addressForm.address.trim() || createAddress.isPending}
              className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-lg bg-fresh px-4 py-2 text-sm font-bold text-flour disabled:opacity-50"
            >
              <Plus size={18} />
              Добавить место
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="relative block w-full max-w-lg">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-rye" size={18} />
              <input
                value={placeSearch}
                onChange={(event) => setPlaceSearch(event.target.value)}
                className={`${inputCls} pl-10`}
                placeholder="Название, адрес или код места"
              />
            </label>
            <p className="text-sm font-semibold text-rye">Показано: {visibleAddresses.length} из {addresses.length}</p>
          </div>
          <div className="mt-4 divide-y divide-wheat-deep border-y border-wheat-deep">
            {visibleAddresses.map((address) => (
              <div key={address.id} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="font-semibold text-crust">{address.name}</p>
                    {address.externalId && <span className="text-xs text-rye">Код {address.externalId}</span>}
                  </div>
                  <p className={`mt-0.5 text-sm ${address.address === 'Адрес не указан' ? 'font-semibold text-ember' : 'text-rye'}`}>
                    {address.address}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateAddress.mutate({ id: address.id, data: { isDefault: true } })}
                    disabled={address.isDefault || updateAddress.isPending || deleteAddress.isPending}
                    className={`manager-action min-h-10 rounded-lg px-3 py-2 text-xs font-bold ${address.isDefault ? 'bg-fresh/15 text-fresh' : 'text-golden-deep hover:bg-wheat'}`}
                  >
                    {address.isDefault ? 'Основное место' : 'Сделать основным'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Удалить место «${address.name}»? Это действие нельзя отменить.`)) {
                        deleteAddress.mutate(address.id);
                      }
                    }}
                    disabled={deleteAddress.isPending || updateAddress.isPending}
                    className="manager-action flex h-10 w-10 items-center justify-center rounded-lg text-ember hover:bg-ember/10 disabled:opacity-50"
                    title={`Удалить место «${address.name}»`}
                    aria-label={`Удалить место «${address.name}»`}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))}
            {!addresses.length && <EmptyLine>Добавьте первое место доставки.</EmptyLine>}
            {addresses.length > 0 && !visibleAddresses.length && <EmptyLine>Места по этому запросу не найдены.</EmptyLine>}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-wheat-deep text-left text-bark">
              <tr>
                <th className="px-2 py-2 font-semibold">Подключён</th>
                <th className="px-2 py-2 font-semibold">Роль</th>
                <th className="px-2 py-2 font-semibold">Доступ к месту</th>
                <th className="px-2 py-2 font-semibold">Последний вход</th>
                <th className="px-2 py-2 font-semibold">Статус</th>
                <th className="w-12 px-2 py-2"><span className="sr-only">Удалить</span></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-wheat-deep/70">
                  <td className="px-2 py-3 text-bark">{new Date(user.createdAt).toLocaleDateString('ru-RU')}</td>
                  <td className="px-2 py-3">
                    <select
                      value={user.role}
                      onChange={(event) => updateUser.mutate({
                        id: user.id,
                        data: { role: event.target.value, ...(event.target.value === 'owner' ? { deliveryAddressId: null } : {}) }
                      })}
                      className={inputCls}
                    >
                      {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-3">
                    <select
                      value={user.deliveryAddressId || ''}
                      onChange={(event) => updateUser.mutate({ id: user.id, data: { deliveryAddressId: event.target.value || null } })}
                      disabled={user.role === 'owner'}
                      className={inputCls}
                    >
                      <option value="">Все места</option>
                      {addresses.map((address) => <option key={address.id} value={address.id}>{address.name}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-3 text-rye">{user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleString('ru-RU') : 'Не входил'}</td>
                  <td className="px-2 py-3">
                    <button
                      type="button"
                      onClick={() => updateUser.mutate({ id: user.id, data: { status: user.status === 'active' ? 'disabled' : 'active' } })}
                      className={`manager-action min-h-10 rounded-lg px-3 py-2 text-xs font-bold ${user.status === 'active' ? 'bg-fresh/15 text-fresh' : 'bg-ember/15 text-ember'}`}
                    >
                      {user.status === 'active' ? 'Активен' : 'Отключён'}
                    </button>
                  </td>
                  <td className="px-2 py-3 text-right">
                    {(isAdmin || user.role !== 'owner') && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Удалить сотрудника? Его доступ к MAX будет отозван. Это действие нельзя отменить.')) {
                            deleteUser.mutate(user.id);
                          }
                        }}
                        disabled={deleteUser.isPending || updateUser.isPending}
                        className="manager-action flex h-10 w-10 items-center justify-center rounded-lg text-ember hover:bg-ember/10 disabled:opacity-50"
                        title="Удалить сотрудника"
                        aria-label="Удалить сотрудника"
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!users.length && <tr><td colSpan={6}><EmptyLine>Сотрудников пока нет. Создайте приглашение.</EmptyLine></td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'invites' && (
        <div className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[200px_minmax(220px,1fr)_150px_auto] xl:items-end">
            <Field label="Роль">
              <select
                value={inviteForm.role}
                onChange={(event) => setInviteForm((form) => ({
                  ...form,
                  role: event.target.value,
                  deliveryAddressId: event.target.value === 'owner' ? '' : form.deliveryAddressId
                }))}
                className={inputCls}
              >
                {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Место">
              <select
                value={inviteForm.deliveryAddressId}
                onChange={(event) => setInviteForm((form) => ({ ...form, deliveryAddressId: event.target.value }))}
                disabled={inviteForm.role === 'owner'}
                className={inputCls}
              >
                <option value="">Все места</option>
                {addresses.map((address) => <option key={address.id} value={address.id}>{address.name}</option>)}
              </select>
            </Field>
            <Field label="Срок ссылки">
              <select value={inviteForm.expiresInHours} onChange={(event) => setInviteForm((form) => ({ ...form, expiresInHours: event.target.value }))} className={inputCls}>
                <option value="24">24 часа</option>
                <option value="72">3 дня</option>
                <option value="168">7 дней</option>
              </select>
            </Field>
            <button
              type="button"
              onClick={() => createInvite.mutate({
                role: inviteForm.role,
                deliveryAddressId: inviteForm.role === 'owner' ? null : (inviteForm.deliveryAddressId || null),
                expiresInHours: Number(inviteForm.expiresInHours)
              })}
              disabled={createInvite.isPending}
              className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-lg bg-fresh px-4 py-2 text-sm font-bold text-flour"
            >
              <UserPlus size={18} />
              Создать ссылку
            </button>
          </div>

          {inviteResult && (
            <div className="mt-4 border-y border-fresh/30 bg-fresh/10 px-3 py-3">
              <p className="font-semibold text-crust">Ссылка создана и показывается только сейчас</p>
              {inviteResult.url ? (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input readOnly value={inviteResult.url} className={`${inputCls} min-w-0 flex-1`} />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(inviteResult.url)}
                    className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-lg bg-crust px-4 py-2 text-sm font-bold text-egg"
                  >
                    <Clipboard size={18} />
                    Копировать
                  </button>
                </div>
              ) : (
                <ErrorMessage className="mt-2">Не задан корректный MAX_BOT_NAME. Код приглашения: {inviteResult.startParam}</ErrorMessage>
              )}
            </div>
          )}

          <div className="mt-4 divide-y divide-wheat-deep border-y border-wheat-deep">
            {invites.map((invite) => {
              const open = !invite.usedAt && !invite.revokedAt && new Date(invite.expiresAt) > new Date();
              const state = invite.usedAt ? 'Использовано' : invite.revokedAt ? 'Отозвано' : open ? 'Активно' : 'Истекло';
              return (
                <div key={invite.id} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-crust">{roleLabels[invite.role] || invite.role} · {invite.deliveryAddress?.name || 'Все места'}</p>
                    <p className="text-rye">до {new Date(invite.expiresAt).toLocaleString('ru-RU')} · {state}</p>
                  </div>
                  {open && (
                    <button type="button" onClick={() => revokeInvite.mutate(invite.id)} className="manager-action min-h-10 rounded-lg px-3 py-2 text-xs font-bold text-ember hover:bg-ember/10">
                      Отозвать
                    </button>
                  )}
                </div>
              );
            })}
            {!invites.length && <EmptyLine>Приглашений пока нет.</EmptyLine>}
          </div>
        </div>
      )}
    </section>
  );
}

function emptyOrganization() {
  return { name: '', inn: '', description: '', managerId: '', priceTemplateId: '' };
}

function Field({ label, required, className = '', children }) {
  return (
    <label className={className}>
      <span className={labelCls}>{label}{required ? <span className="text-ember"> *</span> : null}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

function ErrorMessage({ className = '', children }) {
  return <p className={`rounded-lg bg-ember/10 px-3 py-2 text-sm font-semibold text-ember ${className}`}>{children}</p>;
}

function EmptyLine({ children }) {
  return <p className="px-3 py-8 text-center text-sm text-rye">{children}</p>;
}

function ImportStat({ label, value, detail, warning = false }) {
  return (
    <div className="min-w-0 px-2">
      <p className={`text-2xl font-bold ${warning ? 'text-ember' : 'text-crust'}`}>{value}</p>
      <p className="text-sm font-semibold text-bark">{label}</p>
      <p className="mt-0.5 text-xs text-rye">{detail}</p>
    </div>
  );
}
