import { useState } from 'react';
import { useLocation } from '../router';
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
  const totalProducts = products?.length || 0;

  const filtered = (products || []).filter(p => {
    if (activeCategory && p.category !== activeCategory) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="app-page mx-auto max-w-lg px-4 pb-6 pt-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-semibold leading-tight text-crust">Витрина</h1>
          <p className="mt-1 text-sm text-rye">
            {totalProducts ? `${totalProducts} позиций` : 'Загружаем позиции'} · индивидуальные цены
          </p>
        </div>
        <span className="rounded-full bg-sage px-3 py-1 text-xs font-bold uppercase text-fresh">B2B</span>
      </div>

      <div className="sticky top-0 z-20 -mx-4 mt-4 border-y border-wheat-deep/70 bg-wheat/92 px-4 py-3 backdrop-blur-xl">
        <div className="relative">
          <input
            type="text"
            placeholder="Найти хлеб, сдобу, печенье..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-2xl border border-wheat-deep bg-flour/95 px-4 py-3 text-crust shadow-sm placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30"
          />
        </div>

        <div className="scrollbar-hide -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          <Pill active={!activeCategory} onClick={() => setActiveCategory(null)}>Все</Pill>
          {categories?.map(cat => (
            <Pill key={cat} active={activeCategory === cat} onClick={() => setActiveCategory(cat)}>{cat}</Pill>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl bg-wheat-deep/60" />)}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {filtered.map((product, i) => {
          const qty = qtyOf(product.id);
          const hasPrice = product.price != null && Number(product.price) > 0;
          return (
            <div
              key={product.id}
              className="pressable animate-rise elevated-card flex items-center gap-3 rounded-[22px] p-2.5"
              style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
            >
              <ProductImage src={product.imageUrl} alt={product.name} className="h-[76px] w-[76px] shrink-0" />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-fresh">
                  <IconWheat width={13} height={13} />
                  <span className="text-[10px] font-bold uppercase">Свежее сегодня</span>
                </div>
                <p className="font-display mt-1 line-clamp-2 text-[16px] font-semibold leading-snug text-crust">{product.name}</p>
                <p className="price-chip mt-1.5 tnum">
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
                  onClick={() => { if (!hasPrice) return; addItem({ id: product.id, name: product.name, price: product.price, imageUrl: product.imageUrl }); if (navigator.vibrate) navigator.vibrate(8); }}
                  disabled={!hasPrice}
                  aria-label={`Добавить ${product.name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-golden text-crust shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:bg-wheat-deep disabled:text-rye/60"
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
      className={`pressable whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${
        active ? 'bg-crust text-flour shadow-md shadow-crust/15' : 'border border-wheat-deep bg-flour/90 text-bark hover:border-golden/60'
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
      className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-flour text-crust shadow-sm"
    >
      {children}
    </button>
  );
}
