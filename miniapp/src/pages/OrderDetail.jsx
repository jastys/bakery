import { useParams, useNavigate } from '../router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import ProductImage from '../components/ProductImage';
import { IconArrowLeft, IconCheck, IconClock } from '../components/Icons';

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

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: order, isLoading } = useQuery({ queryKey: ['order', id], queryFn: () => api.orders.get(id) });

  if (isLoading) return <div className="mx-auto max-w-lg px-4 pt-20 text-center text-rye">Загрузка…</div>;
  if (!order) return <div className="mx-auto max-w-lg px-4 pt-20 text-center text-rye">Заказ не найден</div>;

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <button onClick={() => navigate('/orders')} className="mb-3 flex items-center gap-1 font-semibold text-golden-deep">
        <IconArrowLeft width={20} height={20} /> К заказам
      </button>

      {order.status === 'new' && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-fresh/10 px-4 py-3 text-fresh">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-fresh/15">
            <IconCheck width={20} height={20} />
          </span>
          <span className="font-semibold">Заказ принят! Менеджер скоро его подтвердит.</span>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-crust">Заказ №{order.id.slice(0, 8)}</h1>
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${statusStyles[order.status]}`}>
          {statusLabels[order.status]}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-rye">
        <span className="flex items-center gap-1.5"><IconClock width={15} height={15} /> {new Date(order.createdAt).toLocaleDateString('ru-RU')}</span>
        {order.deliveryDate && <span>Доставка: {new Date(order.deliveryDate).toLocaleDateString('ru-RU')}</span>}
      </div>
      {order.deliveryAddressText && (
        <p className="mt-2 rounded-xl bg-wheat-deep/50 px-3 py-2 text-sm text-bark">
          Адрес доставки: {order.deliveryAddressText}
        </p>
      )}
      {order.comment && <p className="mt-2 rounded-xl bg-wheat-deep/50 px-3 py-2 text-sm text-bark">{order.comment}</p>}

      <h2 className="font-display mt-5 mb-2 text-lg font-semibold text-crust">Состав</h2>
      <div className="space-y-2">
        {order.items?.map(item => (
          <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-wheat-deep bg-flour p-2.5">
            <ProductImage src={item.product?.imageUrl} alt={item.productName} className="h-14 w-14 shrink-0" rounded="rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="font-display truncate font-semibold text-crust">{item.productName}</p>
              <p className="text-sm text-rye tnum">{Number(item.quantity)} × {Number(item.price).toFixed(2)} ₽</p>
            </div>
            <p className="font-bold text-crust tnum">{Number(item.total).toFixed(2)} ₽</p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-crust p-4 text-flour">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-lg font-semibold">Итого</span>
          <span className="font-display text-2xl font-semibold text-egg tnum">{Number(order.totalAmount || 0).toFixed(2)} ₽</span>
        </div>
        {order.loyaltyEarned > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-egg">
            <IconCheck width={15} height={15} /> Начислено +{order.loyaltyEarned} баллов
          </p>
        )}
      </div>
    </div>
  );
}
