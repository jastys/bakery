import { useNavigate, useLocation } from 'react-router-dom';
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
  const itemCount = useCartStore(s => s.items.length);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-wheat-deep bg-flour/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-1">
        {tabs.map(({ path, label, Icon }) => {
          const active = location.pathname === path;
          return (
            <button
              key={path}
              onClick={() => navigate(path)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? 'text-golden-deep' : 'text-rye'
              }`}
            >
              <span className="relative">
                <Icon width={23} height={23} strokeWidth={active ? 2.1 : 1.75} />
                {path === '/cart' && itemCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-ember px-1 text-[10px] font-bold text-flour tnum" style={{ height: 18, minWidth: 18 }}>
                    {itemCount > 99 ? '99+' : itemCount}
                  </span>
                )}
              </span>
              <span>{label}</span>
              {active && <span className="absolute top-0 h-0.5 w-7 rounded-full bg-golden" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
