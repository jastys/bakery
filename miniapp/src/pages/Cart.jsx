import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCartStore } from '../stores/cartStore';
import { api } from '../api/client';
import ProductImage from '../components/ProductImage';
import { IconPlus, IconMinus, IconCart, IconCheck, IconTrash, IconRepeat } from '../components/Icons';

export default function Cart() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { items, updateQuantity, removeItem, clear, loadItems } = useCartStore();
  const [deliveryDate, setDeliveryDate] = useState('');
  const [comment, setComment] = useState('');
  const [usefPoints, setUsePoints] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [newAddressName, setNewAddressName] = useState('');
  const [newAddressText, setNewAddressText] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [showTemplateInput, setShowTemplateInput] = useState(false);

  const { data: profile } = useQuery({ queryKey: ['profile'], queryFn: api.profile });
  const { data: addresses } = useQuery({ queryKey: ['addresses'], queryFn: api.addresses.list });
  const { data: templates } = useQuery({ queryKey: ['templates'], queryFn: api.templates.list });

  const points = profile?.loyaltyPoints || 0;

  const subtotal = items.reduce((sum, i) => sum + (i.price || 0) * i.quantity, 0);
  const maxPoints = Math.min(points, Math.floor(subtotal * 0.2));
  const loyaltyToUse = usefPoints ? maxPoints : 0;
  const total = Math.max(0, subtotal - loyaltyToUse);

  const createOrder = useMutation({
    mutationFn: (data) => api.orders.create(data),
    onSuccess: (order) => {
      clear();
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      navigate(`/order/${order.id}`);
    }
  });

  const createAddress = useMutation({
    mutationFn: (data) => api.addresses.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      setShowAddAddress(false);
      setNewAddressName('');
      setNewAddressText('');
    }
  });

  const createTemplate = useMutation({
    mutationFn: () => api.templates.create({
      name: templateName,
      items: items.map(i => ({ productId: i.product.id, quantity: i.quantity }))
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      setTemplateName('');
      setShowTemplateInput(false);
    }
  });

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-20 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-wheat-deep text-golden-deep">
          <IconCart width={38} height={38} />
        </div>
        <h2 className="font-display mt-4 text-xl font-semibold text-crust">Корзина пуста</h2>
        <p className="mt-1 text-rye">Соберите заказ из свежей витрины</p>
        <button
          onClick={() => navigate('/catalog')}
          className="mt-6 rounded-2xl bg-golden px-6 py-3 font-bold text-crust transition active:scale-95"
        >
          Открыть витрину
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <h1 className="font-display text-[26px] font-semibold text-crust">Корзина</h1>

      <div className="mt-4 space-y-2.5">
        {items.map(item => (
          <div key={item.product.id} className="flex items-center gap-3 rounded-2xl border border-wheat-deep bg-flour p-2.5">
            <ProductImage src={item.product.imageUrl} alt={item.product.name} className="h-16 w-16 shrink-0" rounded="rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="font-display truncate font-semibold text-crust">{item.product.name}</p>
              <p className="text-sm text-rye tnum">{Number(item.price).toFixed(2)} ₽ × {item.quantity}</p>
            </div>
            <button
              onClick={() => removeItem(item.product.id)}
              aria-label={`Удалить ${item.product.name}`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-rye/50 transition hover:bg-ember/10 hover:text-ember active:scale-90"
            >
              <IconTrash width={16} height={16} />
            </button>
            <div className="text-right">
              <p className="font-bold text-crust tnum">{(Number(item.price) * item.quantity).toFixed(2)} ₽</p>
              <div className="mt-1 flex items-center gap-1.5">
                <button onClick={() => updateQuantity(item.product.id, item.quantity - 1)} aria-label="Меньше" className="flex h-7 w-7 items-center justify-center rounded-full bg-wheat text-crust active:scale-90"><IconMinus width={16} height={16} /></button>
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={e => { const v = parseInt(e.target.value) || 0; if (v > 0) updateQuantity(item.product.id, v); }}
                  className="w-8 text-center text-sm font-bold tnum bg-transparent border-none outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button onClick={() => updateQuantity(item.product.id, item.quantity + 1)} aria-label="Больше" className="flex h-7 w-7 items-center justify-center rounded-full bg-wheat text-crust active:scale-90"><IconPlus width={16} height={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {addresses && addresses.length > 0 ? (
          <div>
            <label className="block text-sm font-semibold text-bark">Адрес доставки</label>
            <select
              value={selectedAddressId}
              onChange={e => setSelectedAddressId(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
            >
              <option value="">Выберите адрес</option>
              {addresses.map(a => (
                <option key={a.id} value={a.id}>{a.name} — {a.address}</option>
              ))}
            </select>
            <button
              onClick={() => setShowAddAddress(v => !v)}
              className="mt-2 text-sm font-semibold text-golden-deep"
            >
              + Добавить адрес
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowAddAddress(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-wheat-deep py-3 text-sm font-semibold text-rye transition active:scale-[0.98] hover:bg-wheat-deep/30"
          >
            <IconPlus width={16} height={16} />
            + Добавить адрес
          </button>
        )}

        {showAddAddress && (
          <div className="space-y-2 rounded-2xl border border-wheat-deep bg-flour p-4">
            <input
              type="text"
              placeholder="Название (напр. Основной склад)"
              value={newAddressName}
              onChange={e => setNewAddressName(e.target.value)}
              className="w-full rounded-xl border border-wheat-deep bg-flour px-4 py-2.5 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
            />
            <input
              type="text"
              placeholder="Адрес"
              value={newAddressText}
              onChange={e => setNewAddressText(e.target.value)}
              className="w-full rounded-xl border border-wheat-deep bg-flour px-4 py-2.5 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
            />
            <div className="flex gap-2">
              <button
                onClick={() => { setShowAddAddress(false); setNewAddressName(''); setNewAddressText(''); }}
                className="flex-1 rounded-xl border border-wheat-deep py-2 text-sm font-semibold text-rye transition active:scale-95"
              >
                Отмена
              </button>
              <button
                onClick={() => createAddress.mutate({ name: newAddressName, address: newAddressText })}
                disabled={createAddress.isPending || !newAddressName.trim() || !newAddressText.trim()}
                className="flex-1 rounded-xl bg-golden py-2 text-sm font-semibold text-crust transition active:scale-95 disabled:opacity-50"
              >
                {createAddress.isPending ? '…' : 'Сохранить'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <label className="block text-sm font-semibold text-bark">Дата доставки</label>
        <input
          type="date"
          value={deliveryDate}
          onChange={e => setDeliveryDate(e.target.value)}
          className="w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
        />
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Комментарий для пекарни (необязательно)"
          rows={2}
          className="w-full resize-none rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
        />
      </div>

      {templates && templates.length > 0 && (
        <div className="mt-3">
          <label className="block text-sm font-semibold text-bark">Загрузить шаблон</label>
          <select
            value=""
            onChange={e => {
              const id = e.target.value;
              if (!id) return;
              const tpl = templates.find(t => t.id === id);
              if (tpl && tpl.items) loadItems(tpl.items);
            }}
            className="mt-1 w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
          >
            <option value="">Выберите шаблон</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-3">
        {!showTemplateInput ? (
          <button
            onClick={() => setShowTemplateInput(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-wheat-deep py-3 text-sm font-semibold text-rye transition active:scale-[0.98] hover:bg-wheat-deep/30"
          >
            <IconRepeat width={16} height={16} />
            Сохранить как шаблон
          </button>
        ) : (
          <div className="rounded-2xl border border-wheat-deep bg-flour p-4">
            <input
              type="text"
              placeholder="Название шаблона"
              value={templateName}
              onChange={e => setTemplateName(e.target.value)}
              className="w-full rounded-xl border border-wheat-deep bg-flour px-4 py-2.5 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
            />
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => { setShowTemplateInput(false); setTemplateName(''); }}
                className="flex-1 rounded-xl border border-wheat-deep py-2 text-sm font-semibold text-rye transition active:scale-95"
              >
                Отмена
              </button>
              <button
                onClick={() => createTemplate.mutate()}
                disabled={createTemplate.isPending || !templateName.trim()}
                className="flex-1 rounded-xl bg-golden py-2 text-sm font-semibold text-crust transition active:scale-95 disabled:opacity-50"
              >
                {createTemplate.isPending ? '…' : 'Сохранить'}
              </button>
            </div>
          </div>
        )}
      </div>

      {points > 0 && (
        <button
          onClick={() => setUsePoints(v => !v)}
          className="mt-3 flex w-full items-center justify-between rounded-2xl border border-egg bg-egg/20 px-4 py-3 text-left"
        >
          <span>
            <span className="block font-semibold text-crust">Списать баллы</span>
            <span className="block text-sm text-bark tnum">Доступно {maxPoints} ₽ из {points}</span>
          </span>
          <span className={`flex h-7 w-12 items-center rounded-full p-1 transition ${usefPoints ? 'bg-fresh' : 'bg-rye/40'}`}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full bg-flour transition ${usefPoints ? 'translate-x-5' : ''}`}>
              {usefPoints && <IconCheck width={13} height={13} />}
            </span>
          </span>
        </button>
      )}

      <div className="mt-4 rounded-2xl bg-crust p-4 text-flour">
        <Row label="Сумма" value={`${subtotal.toFixed(2)} ₽`} />
        {loyaltyToUse > 0 && <Row label="Списано баллами" value={`−${loyaltyToUse.toFixed(2)} ₽`} accent />}
        <div className="my-3 h-px bg-flour/15" />
        <div className="flex items-baseline justify-between">
          <span className="font-display text-lg font-semibold">Итого</span>
          <span className="font-display text-2xl font-semibold text-egg tnum">{total.toFixed(2)} ₽</span>
        </div>
      </div>

      <button
        onClick={() => createOrder.mutate({
          items: items.map(i => ({ productId: i.product.id, quantity: i.quantity })),
          deliveryDate: deliveryDate || null,
          comment: comment || null,
          loyaltyToUse,
          addressId: selectedAddressId || null
        })}
        disabled={createOrder.isPending}
        className="mt-4 w-full rounded-2xl bg-golden py-4 text-center font-display text-lg font-semibold text-crust transition active:scale-[0.98] disabled:opacity-60"
      >
        {createOrder.isPending ? 'Оформляем…' : 'Оформить заказ'}
      </button>

      {createOrder.isError && (
        <p className="mt-2 text-center text-ember">{createOrder.error.message}</p>
      )}
    </div>
  );
}

function Row({ label, value, accent }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-flour/70">{label}</span>
      <span className={`font-semibold tnum ${accent ? 'text-egg' : ''}`}>{value}</span>
    </div>
  );
}
