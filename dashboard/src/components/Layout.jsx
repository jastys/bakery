import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { setManagerAuth } from '../api/client';

const sv = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const IconOrders = (p) => <svg {...sv} {...p}><path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5V3Z" /><path d="M9 8h6M9 12h6" /></svg>;
const IconClients = (p) => <svg {...sv} {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 19c1-3 3.4-4.2 6-4.2s5 1.2 6 4.2" /><path d="M16 5.2A3 3 0 0 1 16 11" /><path d="M21 19c-.6-2-1.8-3.2-3.5-3.8" /></svg>;
const IconProducts = (p) => <svg {...sv} {...p}><path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" /><path d="M3 7.5V16l9 4.5 9-4.5V7.5" /><path d="m7.5 5.2 9 4.6" /></svg>;
const IconPromo = (p) => <svg {...sv} {...p}><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 3 12V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.6Z" /><circle cx="7.5" cy="7.5" r="1.2" /></svg>;
const IconSync = (p) => <svg {...sv} {...p}><path d="M4 9a6 6 0 0 1 6-6h6" /><path d="m14 1 3 2-3 2" /><path d="M20 15a6 6 0 0 1-6 6H8" /><path d="m10 23-3-2 3-2" /></svg>;
const IconChart = (p) => <svg {...sv} {...p}><path d="M3 3v18h18" /><path d="m7 16 4-8 4 4 4-6" /></svg>;
const IconManagers = (p) => <svg {...sv} {...p}><circle cx="12" cy="9" r="3" /><path d="M6 18v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1" /><circle cx="18.5" cy="7.5" r="2" fill="currentColor" /><path d="M16 13h5v2h-5z" /><circle cx="5.5" cy="7.5" r="2" fill="currentColor" /><path d="M5 13h3v2H5z" /></svg>;
const IconWheatMark = (p) => <svg {...sv} {...p}><path d="M12 22V9" /><path d="M12 9c0-2 1.5-3.5 3.5-3.5C15.5 7.5 14 9 12 9Z" /><path d="M12 9c0-2-1.5-3.5-3.5-3.5C8.5 7.5 10 9 12 9Z" /><path d="M12 14c0-2 1.5-3.5 3.5-3.5C15.5 12.5 14 14 12 14Z" /><path d="M12 14c0-2-1.5-3.5-3.5-3.5C8.5 12.5 10 14 12 14Z" /></svg>;
const IconPriceUpload = (p) => <svg {...sv} {...p}><path d="M16 16V8M12 16v-5M8 16v-3M4 20h16M4 4h16" /></svg>;

const navItems = [
  { to: '/manager/analytics', label: 'Аналитика', Icon: IconChart },
  { to: '/manager/orders', label: 'Заказы', Icon: IconOrders, end: true },
  { to: '/manager/products', label: 'Номенклатура', Icon: IconProducts },
  { to: '/manager/clients', label: 'Клиенты', Icon: IconClients },
  { to: '/manager/managers', label: 'Менеджеры', Icon: IconManagers },
  { to: '/manager/promotions', label: 'Акции', Icon: IconPromo },
  { to: '/manager/sync', label: 'Синхронизация', Icon: IconSync },
  { to: '/manager/price-upload', label: 'Загрузка цен', Icon: IconPriceUpload },
];

export default function Layout() {
  const navigate = useNavigate();
  const handleLogout = () => { setManagerAuth(null); navigate('/manager/login'); };

  return (
    <div className="min-h-screen bg-wheat">
      <header className="flex items-center justify-between bg-crust px-6 py-3 text-flour">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-golden text-crust">
            <IconWheatMark width={20} height={20} />
          </span>
          <span className="font-display text-lg font-semibold">Хлебокомбинат</span>
          <span className="ml-1 hidden text-sm text-flour/60 sm:inline">панель менеджера</span>
        </div>
        <button onClick={handleLogout} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-flour/70 transition hover:bg-flour/10 hover:text-flour">
          Выйти
        </button>
      </header>

      <div className="flex">
        <nav className="min-h-[calc(100vh-57px)] w-60 border-r border-wheat-deep bg-flour p-3">
          {navItems.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive ? 'bg-golden/15 text-golden-deep' : 'text-bark hover:bg-wheat'
                }`
              }
            >
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
