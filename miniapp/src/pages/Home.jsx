import { useNavigate } from '../router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useCartStore } from '../stores/cartStore';
import ProductImage from '../components/ProductImage';
import { IconRepeat, IconClock, IconWheat } from '../components/Icons';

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

  const { data: products, isLoading: productsLoading } = useQuery({ queryKey: ['catalog'], queryFn: api.catalog.list });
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
  const orderCount = orders?.length || 0;
  const productCount = productsLoading ? '...' : (products?.length ?? 0);

  return (
    <div className="app-page mx-auto max-w-lg px-4 pb-7 pt-5">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center rounded-full border border-wheat-deep bg-flour/80 px-3 py-1 text-xs font-bold uppercase text-rye shadow-sm">
            {greeting()} · <span className="ml-1 capitalize">{dateLabel}</span>
          </p>
          <h1 className="font-display mt-3 text-[26px] font-semibold leading-[1.08] text-crust">
            Свежая выпечка <span className="crumb-underline">без звонков и таблиц</span>
          </h1>
        </div>
        <button
          onClick={() => navigate('/profile')}
          aria-label="Открыть профиль"
          className="pressable flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-crust text-egg shadow-lg shadow-crust/15"
        >
          <IconWheat width={25} height={25} />
        </button>
      </header>

      <section className="animate-rise elevated-card mt-5 overflow-hidden rounded-[24px] bg-crust text-flour">
        <div className="relative h-40">
          <ProductImage
            src="https://images.unsplash.com/photo-1568254183919-78a4f43a2877?w=900&q=80&auto=format&fit=crop"
            alt="Свежая выпечка хлебокомбината"
            rounded="rounded-none"
            className="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-crust via-crust/58 to-transparent" />
          <div className="absolute left-4 top-4 rounded-full bg-flour/92 px-3 py-1 text-xs font-bold uppercase text-crust shadow-sm">
            Приём заказов открыт
          </div>
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <p className="text-sm font-semibold text-egg">Индивидуальные цены уже в каталоге</p>
            <p className="font-display mt-0.5 text-xl font-semibold leading-tight">Соберите поставку за пару минут</p>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2 bg-crust p-3">
          <button
            onClick={() => navigate('/catalog')}
            className="pressable rounded-2xl bg-golden py-3 text-center font-bold text-crust shadow-sm shadow-golden/20"
          >
            Собрать заказ
          </button>
          {lastOrder && (
            <button
              onClick={() => { loadItems(lastOrder.items); navigate('/cart'); }}
              aria-label="Быстрый повтор прошлого заказа"
              className="pressable flex items-center gap-2 rounded-2xl border border-flour/25 px-4 font-semibold text-flour hover:bg-flour/10"
            >
              <IconRepeat width={18} height={18} />
              Повтор
            </button>
          )}
        </div>
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <MiniStat label="Товаров" value={productCount} />
        <MiniStat label="Заказов" value={orderCount} />
      </div>

      <div className="mt-6 flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold text-crust">Категории</h2>
        <button onClick={() => navigate('/catalog')} className="text-sm font-semibold text-golden-deep">
          Весь каталог
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {categories.length === 0 && (
          <p className="col-span-2 flex items-center gap-2 py-6 text-rye">
            <IconClock width={18} height={18} /> {productsLoading ? 'Загружаем витрину…' : 'Номенклатура пока не назначена'}
          </p>
        )}
        {categories.map((cat, i) => (
          <button
            key={cat.name}
            onClick={() => navigate('/catalog', { state: { category: cat.name } })}
            className="pressable group elevated-card overflow-hidden rounded-[20px] text-left"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <ProductImage src={cat.cover} alt={cat.name} rounded="rounded-none" className="h-24 w-full transition duration-300 group-hover:scale-[1.04]" />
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

function MiniStat({ label, value }) {
  return (
    <div className="soft-panel rounded-2xl px-3 py-2.5">
      <p className="text-[11px] font-bold uppercase text-rye">{label}</p>
      <p className="font-display text-xl font-semibold text-crust tnum">{value}</p>
    </div>
  );
}
