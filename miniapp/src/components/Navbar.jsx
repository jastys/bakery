import { useNavigate, useLocation } from '../router';
import { useCartStore } from '../stores/cartStore';
import { IconHome, IconCatalog, IconCart, IconReceipt, IconUser } from './Icons';

const tabs = [
  { path: '/', label: 'Главная', Icon: IconHome },
  { path: '/catalog', label: 'Каталог', Icon: IconCatalog },
  { path: '/cart', label: 'Корзина', Icon: IconCart },
  { path: '/orders', label: 'Заказы', Icon: IconReceipt },
  { path: '/profile', label: 'Профиль', Icon: IconUser },
];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const itemCount = useCartStore(s => s.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 px-3 pb-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div className="soft-panel mx-auto flex h-[70px] max-w-lg items-center justify-around rounded-[24px] px-1.5">
        {tabs.map(({ path, label, Icon }) => {
          const active = location.pathname === path;
          return (
            <button
              key={path}
              onClick={() => navigate(path)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`pressable relative flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-bold ${
                active ? 'bg-crust text-egg shadow-lg shadow-crust/15' : 'text-rye hover:bg-flour/70 hover:text-bark'
              }`}
            >
              <span className="relative">
                <Icon width={23} height={23} strokeWidth={active ? 2.1 : 1.75} />
                {path === '/cart' && itemCount > 0 && (
                  <span className="absolute -right-2.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-flour bg-ember px-1 text-[10px] font-bold text-flour tnum">
                    {itemCount > 99 ? '99+' : itemCount}
                  </span>
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
