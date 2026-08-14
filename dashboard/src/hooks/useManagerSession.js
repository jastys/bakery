import { useQuery } from '@tanstack/react-query';
import { api, getToken } from '../api/client';

export function useManagerSession() {
  return useQuery({
    queryKey: ['manager-session'],
    queryFn: api.auth.me,
    enabled: Boolean(getToken()),
    staleTime: 60_000,
    retry: false
  });
}
