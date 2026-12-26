import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import Loader from '../../components/Loader';
import Seo from '../../components/Seo';
import { signOutAdmin } from '../../lib/admin';
import { getErrorMessage } from '../../lib/utils/errors';
import { supabase } from '../../lib/supabase';
import { fetchToolsAccess } from '../../lib/toolsAccess';
import { ToolsAccessContext } from './toolsAccessContext';

type State =
  | { status: 'checking' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string }
  | { status: 'closed' }
  | { status: 'denied'; email: string }
  | { status: 'granted'; disabled: ReadonlySet<string> };

async function resolveAccess(): Promise<State> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email;
  if (!email) return { status: 'signed-out' };
  const access = await fetchToolsAccess();
  if (!access.enabled) return { status: 'closed' };
  if (!access.allowed) return { status: 'denied', email };
  return { status: 'granted', disabled: new Set(access.disabledTools) };
}

type MessageProps = { title: string; text: string; children?: React.ReactNode };

function Message({ title, text, children }: Readonly<MessageProps>) {
  return (
    <section className="container-max py-16">
      <Seo title="Narzędzia (beta) | Fundacja „Zapłon”" noindex />
      <div className="card mx-auto max-w-lg space-y-4 p-6">
        <h1 className="font-heading text-2xl font-semibold">{title}</h1>
        <p className="text-sm" role="status">
          {text}
        </p>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    </section>
  );
}

/**
 * Bramka wersji beta: narzędzia widzą tylko zalogowane osoby z listy (oraz administratorzy), gdy beta jest
 * włączona. Bramka ukrywa narzędzia w interfejsie; same narzędzia działają w przeglądarce i nie przetwarzają
 * danych na serwerze, więc nie jest to zabezpieczenie poufności kodu.
 */
export default function ToolsGate({ children }: Readonly<{ children: React.ReactNode }>) {
  const [state, setState] = useState<State>({ status: 'checking' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ status: 'checking' });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    resolveAccess()
      .then((next) => alive && setState(next))
      .catch((error: unknown) => {
        if (alive)
          setState({
            status: 'error',
            message: getErrorMessage(error, 'Nie udało się sprawdzić dostępu do narzędzi.'),
          });
      });
    // Wylogowanie w innej karcie od razu zamyka narzędzia.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setState({ status: 'signed-out' });
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [attempt]);

  const value = useMemo(
    () => ({ disabled: state.status === 'granted' ? state.disabled : new Set<string>() }),
    [state],
  );

  switch (state.status) {
    case 'checking':
      return <Loader />;
    case 'signed-out':
      return (
        <Message
          title="Narzędzia są w wersji beta"
          text="Dostęp mają wybrane osoby. Zaloguj się kontem fundacji albo kontem gościa, a potem wróć na tę stronę."
        >
          <Link href="/admin/login" className="btn btn-primary">
            Zaloguj się
          </Link>
        </Message>
      );
    case 'error':
      return (
        <Message title="Nie udało się otworzyć narzędzi" text={state.message}>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Spróbuj ponownie
          </button>
        </Message>
      );
    case 'closed':
      return (
        <Message
          title="Narzędzia są chwilowo niedostępne"
          text="Wersja beta jest wyłączona. Wróć za jakiś czas."
        >
          <Link href="/" className="btn btn-secondary">
            Strona główna
          </Link>
        </Message>
      );
    case 'denied':
      return (
        <Message
          title="To konto nie ma dostępu do bety"
          text={`Zalogowano jako ${state.email}. Poproś super administratora o dodanie tego adresu do listy osób testujących.`}
        >
          <button type="button" className="btn btn-secondary" onClick={signOutAdmin}>
            Wyloguj
          </button>
        </Message>
      );
    case 'granted':
      return (
        <ToolsAccessContext.Provider value={value}>
          <div className="panel-warm border-b text-sm">
            <p className="container-max py-2">
              Wersja beta: dostęp mają wybrane osoby. Dane zostają w tej przeglądarce.
            </p>
          </div>
          {children}
        </ToolsAccessContext.Provider>
      );
  }
}
