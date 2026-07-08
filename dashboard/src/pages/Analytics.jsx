import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function AnalyticsPage() {
  const { data: orders, isLoading } = useQuery({
    queryKey: ['manager-orders'],
    queryFn: () => api.orders.list()
  });

  const analytics = useMemo(() => {
    if (!orders || !orders.length) return null;

    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const avgCheck = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const activeClients = new Set(orders.map(o => o.clientId)).size;

    const byDay = {};
    orders.forEach(o => {
      const date = o.createdAt?.slice(0, 10);
      if (!date) return;
      if (!byDay[date]) byDay[date] = { date, count: 0, total: 0 };
      byDay[date].count++;
      byDay[date].total += Number(o.totalAmount) || 0;
    });
    const ordersByDay = Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));

    const productMap = {};
    orders.forEach(o => {
      if (o.items && Array.isArray(o.items)) {
        o.items.forEach(item => {
          const name = item.productName || item.product?.name || '—';
          if (!productMap[name]) productMap[name] = { name, count: 0, total: 0 };
          productMap[name].count += item.quantity || 1;
          productMap[name].total += Number(item.total) || Number(item.price) * (item.quantity || 1) || 0;
        });
      }
    });
    const topProducts = Object.values(productMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const clientMap = {};
    orders.forEach(o => {
      const name = o.client?.name || o.clientId || '—';
      if (!clientMap[name]) clientMap[name] = { name, count: 0, total: 0 };
      clientMap[name].count++;
      clientMap[name].total += Number(o.totalAmount) || 0;
    });
    const topClients = Object.values(clientMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return { totalOrders, totalRevenue, avgCheck, activeClients, ordersByDay, topProducts, topClients };
  }, [orders]);

  if (isLoading) return <p className="text-rye">Загрузка…</p>;
  if (!analytics) return <p className="text-rye">Нет данных для аналитики</p>;

  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-crust">Аналитика</h2>
      <p className="mt-0.5 text-sm text-rye">Сводка по заказам, товарам и клиентам</p>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Всего заказов" value={analytics.totalOrders} />
        <StatCard label="Выручка" value={`${analytics.totalRevenue.toFixed(2)} ₽`} />
        <StatCard label="Средний чек" value={`${analytics.avgCheck.toFixed(2)} ₽`} />
        <StatCard label="Активных клиентов" value={analytics.activeClients} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-wheat-deep bg-flour p-5">
          <h3 className="font-display text-lg font-semibold text-crust mb-4">Заказы по дням</h3>
          {analytics.ordersByDay.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={analytics.ordersByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3e6cf" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#8a6a4f' }} />
                <YAxis tick={{ fontSize: 12, fill: '#8a6a4f' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #f3e6cf', background: '#fffdf8' }}
                  labelFormatter={(label) => `Дата: ${label}`}
                />
                <Line type="monotone" dataKey="count" stroke="#e0922f" strokeWidth={2} dot={{ r: 4, fill: '#e0922f' }} name="Заказов" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-rye">Нет данных</p>
          )}
        </div>

        <div className="rounded-2xl border border-wheat-deep bg-flour p-5">
          <h3 className="font-display text-lg font-semibold text-crust mb-4">Топ-10 товаров</h3>
          {analytics.topProducts.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={analytics.topProducts} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3e6cf" />
                <XAxis type="number" tick={{ fontSize: 12, fill: '#8a6a4f' }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: '#8a6a4f' }} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #f3e6cf', background: '#fffdf8' }}
                />
                <Bar dataKey="count" fill="#e0922f" radius={[0, 4, 4, 0]} name="Продано" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-rye">Нет данных о товарах в заказах</p>
          )}
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-wheat-deep bg-flour">
        <div className="px-5 pt-5 pb-3">
          <h3 className="font-display text-lg font-semibold text-crust">Топ-5 клиентов</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-wheat-deep bg-wheat/60 text-bark">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Клиент</th>
              <th className="px-4 py-3 text-left font-semibold">Заказов</th>
              <th className="px-4 py-3 text-left font-semibold">Сумма</th>
            </tr>
          </thead>
          <tbody>
            {analytics.topClients.map(c => (
              <tr key={c.name} className="border-b border-wheat-deep/60 last:border-0 hover:bg-wheat/40">
                <td className="px-4 py-3 font-display font-semibold text-crust">{c.name}</td>
                <td className="px-4 py-3 tnum">{c.count}</td>
                <td className="px-4 py-3 font-medium tnum">{c.total.toFixed(2)} ₽</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-2xl border border-wheat-deep bg-flour p-5">
      <p className="text-sm text-rye">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-crust tnum">{value}</p>
    </div>
  );
}
