import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useCartStore } from '../stores/cartStore';
import { IconReceipt, IconRepeat } from '../components/Icons';

const statusLabels = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  in_production: 'В производстве',
  delivered: 'Доставлен',
  cancelled: 'Отменён'
};

const statusStyles = {
  new: 'bg-egg/40 text-bark',
  confirmed: 'bg-fresh/15 text-fresh',
  in_production: 'bg-golden/20 text-golden-deep',
  delivered: 'bg-wheat-deep text-rye',
  cancelled: 'bg-ember/15 text-ember'
};

export default function Orders() {
  const navigate = useNavigate();
  const loadItems = useCartStore(s => s.loadItems);
  const { data: orders, isLoading } = useQuery({ queryKey: ['orders'], queryFn: api.orders.list });

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <h1 className="font-display text-[26px] font-semibold text-crust">Мои заказы</h1>

      {isLoading && (
        <div className="mt-4 space-y-3">
          {[0, 1].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl bg-wheat-deep/60" />)}
        </div>
      )}

      {!isLoading && orders?.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-wheat-deep py-12 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-wheat-deep text-golden-deep">
            <IconReceipt width={30} height={30} />
          </div>
          <p className="mt-3 font-display text-lg font-semibold text-crust">Заказов пока нет</p>
          <p className="mt-1 text-rye">Первый заказ начните с витрины</p>
          <button onClick={() => navigate('/catalog')} className="mt-5 rounded-2xl bg-golden px-6 py-3 font-bold text-crust active:scale-95">
            Открыть витрину
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {orders?.map((order, i) => (
          <div
            key={order.id}
            className="animate-rise rounded-2xl border border-wheat-deep bg-flour p-4 shadow-sm"
            style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
          >
            <button
              onClick={() => navigate(`/order/${order.id}`)}
              className="block w-full text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-rye tnum">{new Date(order.createdAt).toLocaleDateString('ru-RU')}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusStyles[order.status]}`}>
                  {statusLabels[order.status]}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="font-display font-semibold text-crust">Заказ №{order.id.slice(0, 8)}</span>
                <span className="font-display text-lg font-semibold text-crust tnum">{Number(order.totalAmount || 0).toFixed(2)} ₽</span>
              </div>
              {order.items?.length > 0 && (
                <p className="mt-1 truncate text-sm text-rye">{order.items.map(it => it.productName).join(' · ')}</p>
              )}
            </button>
            <button
              onClick={() => { loadItems(order.items); navigate('/cart'); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-wheat-deep py-2 text-sm font-semibold text-bark transition active:scale-[0.98] hover:bg-wheat-deep/30"
            >
              <IconRepeat width={16} height={16} />
              Повторить
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
