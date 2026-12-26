// src/routes/admin/team/TeamList.tsx
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { listTeam, updateTeamMember, type TeamMember } from '../../../lib/team';
import Loader from '../../../components/Loader';
import Switch from '../../../components/ui/Switch';
import { useToast } from '../../../components/ui/Feedback';
import { getErrorMessage } from '../../../lib/utils/errors';

const ADMIN_TEAM_KEY = ['admin', 'team'] as const;
const PUBLIC_TEAM_KEY = ['team', 'public'] as const;

export default function TeamList() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const {
    data: rows = [],
    isPending: loading,
    error,
    refetch,
  } = useQuery({ queryKey: ADMIN_TEAM_KEY, queryFn: () => listTeam() });

  // Aktualizacja optymistyczna: przełącznik zmienia się od razu, a przy błędzie wraca do poprzedniego stanu.
  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      updateTeamMember(id, { active }),
    onMutate: async ({ id, active }) => {
      await queryClient.cancelQueries({ queryKey: ADMIN_TEAM_KEY });
      const previous = queryClient.getQueryData<TeamMember[]>(ADMIN_TEAM_KEY);
      queryClient.setQueryData<TeamMember[]>(ADMIN_TEAM_KEY, (old) =>
        old?.map((m) => (m.id === id ? { ...m, active } : m)),
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(ADMIN_TEAM_KEY, context.previous);
      toast(getErrorMessage(err, 'Nie udało się zmienić widoczności osoby.'), 'error');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TEAM_KEY });
      void queryClient.invalidateQueries({ queryKey: PUBLIC_TEAM_KEY });
    },
  });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Zespół</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-3 py-2 rounded-xl border"
          >
            Odśwież
          </button>
          <Link to="/admin/zespol/new" className="btn btn-primary">
            Dodaj
          </Link>
        </div>
      </div>

      {renderTeam()}
    </div>
  );

  function renderTeam() {
    if (loading) return <Loader />;
    if (error) {
      return (
        <div className="text-sm text-danger">
          {getErrorMessage(error, 'Błąd pobierania danych.')}
        </div>
      );
    }

    return (
      <ul className="space-y-2">
        {rows.map((m) => (
          <li key={m.id} className="p-3 border rounded-xl flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="font-medium">{m.name}</div>
              <div className="text-sm text-ink-muted">
                {m.role ?? ''} • #{m.order_index}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <Switch
                checked={m.active}
                onChange={(active) => toggleActive.mutate({ id: m.id, active })}
                title={m.active ? 'Widoczny' : 'Ukryty'}
              />
              <Link to={`/admin/zespol/${m.id}`} className="px-3 py-2 rounded-xl border">
                Edytuj
              </Link>
            </div>
          </li>
        ))}
      </ul>
    );
  }
}
