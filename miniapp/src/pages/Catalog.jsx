import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useCartStore } from '../stores/cartStore';
import ProductImage from '../components/ProductImage';
import { IconPlus, IconMinus, IconWheat } from '../components/Icons';

export default function Catalog() {
  const location = useLocation();
  /* v2 — unconditional add-to-cart */
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState(location.state?.category || null);

  const items = useCartStore(s => s.items);
  const addItem = useCartStore(s => s.addItem);
  const updateQuantity = useCartStore(s => s.updateQuantity);

  const qtyOf = (id) => items.find(i => i.product.id === id)?.quantity || 0;

  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: api.catalog.categories });
  const { data: products, isLoading } = useQuery({ queryKey: ['catalog'], queryFn: api.catalog.list });

  const filtered = (products || []).filter(p => {
    if (activeCategory && p.category !== activeCategory) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <h1 className="font-display text-[26px] font-semibold leading-tight text-crust">Витрина</h1>
      <p className="mt-0.5 text-sm text-rye">256 позиций — цены индивидуальные для вашей организации</p>

      <div className="relative mt-4">
        <input
          type="text"
          placeholder="Найти хлеб, сдобу, печенье…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
        />
      </div>

      <div className="scrollbar-hide -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        <Pill active={!activeCategory} onClick={() => setActiveCategory(null)}>Все</Pill>
        {categories?.map(cat => (
          <Pill key={cat} active={activeCategory === cat} onClick={() => setActiveCategory(cat)}>{cat}</Pill>
        ))}
      </div>

      {isLoading && (
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl bg-wheat-deep/60" />)}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {filtered.map((product, i) => {
          const qty = qtyOf(product.id);
          return (
            <div
              key={product.id}
              className="animate-rise flex items-center gap-3 rounded-2xl border border-wheat-deep bg-flour p-3 shadow-sm"
              style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
            >
              <ProductImage src={product.imageUrl} alt={product.name} className="h-20 w-20 shrink-0" />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-fresh">
                  <IconWheat width={13} height={13} />
                  <span className="text-[11px] font-bold uppercase tracking-wide">Свежее сегодня</span>
                </div>
                <p className="font-display truncate text-[17px] font-semibold leading-snug text-crust">{product.name}</p>
                <p className="mt-0.5 font-bold text-crust tnum">
                  {product.price != null ? Number(product.price).toFixed(2) : '—'} ₽
                  <span className="ml-1 text-xs font-medium text-rye">/ {product.unit}</span>
                </p>
              </div>

              {qty > 0 ? (
                <div className="flex shrink-0 items-center gap-2 rounded-full bg-wheat px-1.5 py-1">
                  <Step aria-label="Убрать одну" onClick={() => updateQuantity(product.id, qty - 1)}><IconMinus width={18} height={18} /></Step>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={e => { const v = parseInt(e.target.value) || 0; if (v > 0) updateQuantity(product.id, v); }}
                    className="w-10 text-center font-bold text-crust tnum bg-transparent border-none outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <Step aria-label="Добавить одну" onClick={() => updateQuantity(product.id, qty + 1)}><IconPlus width={18} height={18} /></Step>
                </div>
              ) : (
                <button
                  onClick={() => { addItem({ id: product.id, name: product.name, price: product.price || 0, imageUrl: product.imageUrl }); if (navigator.vibrate) navigator.vibrate(8); }}
                  aria-label={`Добавить ${product.name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-golden text-crust shadow-sm transition active:scale-95"
                >
                  <IconPlus width={22} height={22} strokeWidth={2.2} />
                </button>
              )}
            </div>
          );
        })}

        {!isLoading && filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-wheat-deep py-12 text-center text-rye">
            Ничего не нашлось. Попробуйте другой запрос.
          </div>
        )}
      </div>
    </div>
  );
}

function Pill({ active, children, ...props }) {
  return (
    <button
      {...props}
      className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active ? 'bg-crust text-flour' : 'border border-wheat-deep bg-flour text-bark'
      }`}
    >
      {children}
    </button>
  );
}

function Step({ children, ...props }) {
  return (
    <button
      {...props}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-flour text-crust shadow-sm transition active:scale-90"
    >
      {children}
    </button>
  );
}
