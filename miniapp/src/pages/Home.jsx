import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useCartStore } from '../stores/cartStore';
import ProductImage from '../components/ProductImage';
import { IconSpark, IconRepeat, IconClock } from '../components/Icons';

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Доброе утро';
  if (h < 17) return 'Добрый день';
  return 'Добрый вечер';
}

const dateLabel = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

export default function Home() {
  const navigate = useNavigate();
  const loadItems = useCartStore(s => s.loadItems);

  const { data: promotions } = useQuery({ queryKey: ['promotions'], queryFn: api.promotions.active });
  const { data: products } = useQuery({ queryKey: ['catalog'], queryFn: api.catalog.list });
  const { data: orders } = useQuery({ queryKey: ['orders'], queryFn: api.orders.list });

  const categories = [];
  const seen = new Map();
  for (const p of products || []) {
    if (!p.category) continue;
    if (!seen.has(p.category)) {
      seen.set(p.category, { name: p.category, cover: p.imageUrl, count: 1 });
      categories.push(seen.get(p.category));
    } else {
      seen.get(p.category).count += 1;
    }
  }

  const lastOrder = orders?.[0];

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <p className="text-sm font-semibold uppercase tracking-wide text-rye">
        {greeting()} · <span className="capitalize">{dateLabel}</span>
      </p>
      <h1 className="font-display mt-1 text-[28px] font-semibold leading-tight text-crust">
        Свежий хлеб — <span className="crumb-underline">к вашему прилавку</span>
      </h1>

      <section className="animate-rise mt-4 overflow-hidden rounded-3xl bg-crust text-flour shadow-lg shadow-crust/20">
        <div className="relative h-40">
          <ProductImage
            src="https://images.unsplash.com/photo-1568254183919-78a4f43a2877?w=900&q=80&auto=format&fit=crop"
            alt="Свежая выпечка хлебокомбината"
            rounded="rounded-none"
            className="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-crust via-crust/40 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-egg">Приём заказов открыт</p>
            <p className="font-display text-xl font-semibold">Заказ на сегодня</p>
          </div>
        </div>
        <div className="flex gap-2 p-3">
          <button
            onClick={() => navigate('/catalog')}
            className="flex-1 rounded-2xl bg-golden py-3 text-center font-bold text-crust transition active:scale-[0.98]"
          >
            Собрать заказ
          </button>
          {lastOrder && (
            <button
              onClick={() => { loadItems(lastOrder.items); navigate('/cart'); }}
              aria-label="Быстрый повтор прошлого заказа"
              className="flex items-center gap-2 rounded-2xl border border-flour/25 px-4 font-semibold text-flour transition active:scale-[0.98]"
            >
              <IconRepeat width={18} height={18} />
              Повтор
            </button>
          )}
        </div>
      </section>

      {promotions?.length > 0 && (
        <button
          onClick={() => navigate('/catalog')}
          className="animate-rise mt-3 flex w-full items-center gap-3 rounded-2xl bg-ember px-4 py-3 text-left text-flour shadow-md shadow-ember/20"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-flour/20">
            <IconSpark width={20} height={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-bold">{promotions[0].title}</span>
            <span className="block truncate text-sm text-flour/80">{promotions[0].description}</span>
          </span>
        </button>
      )}

      <div className="mt-6 flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold text-crust">Категории</h2>
        <button onClick={() => navigate('/catalog')} className="text-sm font-semibold text-golden-deep">
          Весь каталог
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {categories.length === 0 && (
          <p className="col-span-2 flex items-center gap-2 py-6 text-rye">
            <IconClock width={18} height={18} /> Загружаем витрину…
          </p>
        )}
        {categories.map((cat, i) => (
          <button
            key={cat.name}
            onClick={() => navigate('/catalog', { state: { category: cat.name } })}
            className="group overflow-hidden rounded-2xl border border-wheat-deep bg-flour text-left shadow-sm transition active:scale-[0.98]"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <ProductImage src={cat.cover} alt={cat.name} rounded="rounded-none" className="h-24 w-full" />
            <div className="px-3 py-2">
              <p className="font-display font-semibold text-crust">{cat.name}</p>
              <p className="text-xs text-rye tnum">{cat.count} позиций</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
