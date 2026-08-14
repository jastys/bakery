import { Link, useLocation } from 'wouter';
import { setManagerAuth } from '../api/client';
import { useManagerSession } from '../hooks/useManagerSession';

const sv = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const IconOrders = (p) => <svg {...sv} {...p}><path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5V3Z" /><path d="M9 8h6M9 12h6" /></svg>;
const IconClients = (p) => <svg {...sv} {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 19c1-3 3.4-4.2 6-4.2s5 1.2 6 4.2" /><path d="M16 5.2A3 3 0 0 1 16 11" /><path d="M21 19c-.6-2-1.8-3.2-3.5-3.8" /></svg>;
const IconProducts = (p) => <svg {...sv} {...p}><path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" /><path d="M3 7.5V16l9 4.5 9-4.5V7.5" /><path d="m7.5 5.2 9 4.6" /></svg>;
const IconChart = (p) => <svg {...sv} {...p}><path d="M3 3v18h18" /><path d="m7 16 4-8 4 4 4-6" /></svg>;
const IconManagers = (p) => <svg {...sv} {...p}><circle cx="12" cy="9" r="3" /><path d="M6 18v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1" /><circle cx="18.5" cy="7.5" r="2" fill="currentColor" /><path d="M16 13h5v2h-5z" /><circle cx="5.5" cy="7.5" r="2" fill="currentColor" /><path d="M5 13h3v2H5z" /></svg>;
const IconWheatMark = (p) => <svg {...sv} {...p}><path d="M12 22V9" /><path d="M12 9c0-2 1.5-3.5 3.5-3.5C15.5 7.5 14 9 12 9Z" /><path d="M12 9c0-2-1.5-3.5-3.5-3.5C8.5 7.5 10 9 12 9Z" /><path d="M12 14c0-2 1.5-3.5 3.5-3.5C15.5 12.5 14 14 12 14Z" /><path d="M12 14c0-2-1.5-3.5-3.5-3.5C8.5 12.5 10 14 12 14Z" /></svg>;
const IconPriceUpload = (p) => <svg {...sv} {...p}><path d="M16 16V8M12 16v-5M8 16v-3M4 20h16M4 4h16" /></svg>;

const navItems = [
  { to: '/manager/analytics', label: 'Аналитика', Icon: IconChart },
  { to: '/manager/orders', label: 'Заказы', Icon: IconOrders, end: true },
  { to: '/manager/products', label: 'Номенклатура', Icon: IconProducts },
  { to: '/manager/clients', label: 'Организации', Icon: IconClients },
  { to: '/manager/managers', label: 'Менеджеры', Icon: IconManagers, adminOnly: true },
  { to: '/manager/price-upload', label: 'Загрузка цен', Icon: IconPriceUpload, adminOnly: true },
];

export default function Layout({ children }) {
  const [location, navigate] = useLocation();
  const { data: manager } = useManagerSession();
  const hasFullAccess = manager?.role === 'admin';
  const roleLabel = manager?.role === 'admin' ? 'Администратор' : 'Менеджер';
  const visibleNavItems = navItems.filter((item) => !item.adminOnly || hasFullAccess);
  const handleLogout = () => { setManagerAuth(null); navigate('/manager/login'); };

  return (
    <div className="min-h-screen overflow-x-hidden bg-wheat">
      <header className="sticky top-0 z-40 border-b border-crust/10 bg-crust/95 text-flour shadow-lg shadow-crust/10 backdrop-blur">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-golden text-crust shadow-sm shadow-golden/25">
              <IconWheatMark width={20} height={20} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-base font-semibold leading-tight sm:text-lg">Хлебокомбинат</span>
              <span className="hidden text-xs font-semibold text-flour/60 sm:block">операционная панель</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden max-w-44 text-right sm:block">
              <p className="truncate text-sm font-semibold text-flour">{manager?.name || 'Менеджер'}</p>
              <p className="text-xs text-flour/60">{roleLabel}</p>
            </div>
            <button onClick={handleLogout} className="manager-action min-h-11 rounded-lg border border-flour/15 px-3 py-2 text-sm font-semibold text-flour/78 hover:bg-flour/10 hover:text-flour">
              Выйти
            </button>
          </div>
        </div>

        <nav className="flex gap-2 overflow-x-auto px-3 pb-3 md:hidden">
          {visibleNavItems.map(({ to, label, Icon, end }) => (
            <Link
              key={to}
              href={to}
              className={`manager-action flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ${
                isActivePath(location, to, end) ? 'bg-golden text-crust shadow-md shadow-black/10' : 'bg-flour/8 text-flour/78'
              }`}
            >
              <Icon width={18} height={18} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </header>

      <div className="flex">
        <nav className="sticky top-[65px] hidden min-h-[calc(100vh-65px)] w-64 shrink-0 border-r border-wheat-deep/80 bg-flour/78 p-4 backdrop-blur md:block">
          <div className="mb-4 rounded-lg border border-wheat-deep bg-wheat/70 px-3 py-3">
            <p className="text-xs font-bold uppercase text-rye">Смена</p>
            <p className="mt-1 truncate font-display text-lg font-semibold text-crust">{manager?.name || 'Сегодня'}</p>
            <p className="mt-0.5 text-xs font-semibold text-rye">{roleLabel}</p>
          </div>
          {visibleNavItems.map(({ to, label, Icon, end }) => (
            <Link
              key={to}
              href={to}
              className={`manager-action mb-1 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-bold ${
                isActivePath(location, to, end) ? 'bg-crust text-egg shadow-md shadow-crust/10' : 'text-bark hover:bg-wheat hover:text-crust'
              }`}
            >
              <Icon />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

function isActivePath(location, target, exact) {
  return exact ? location === target : location === target || location.startsWith(`${target}/`);
}
