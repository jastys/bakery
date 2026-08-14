import { useLocation as useWouterLocation, useParams } from 'wouter';

export function useNavigate() {
  const [, navigate] = useWouterLocation();
  return navigate;
}

export function useLocation() {
  const [current] = useWouterLocation();
  const [pathname, search = ''] = current.split('?');
  return {
    pathname,
    search: search ? `?${search}` : '',
    state: window.history.state || null
  };
}

export { useParams };
