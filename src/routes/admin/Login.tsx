import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { getErrorMessage } from '../../lib/utils/errors';
import { STAFF_DOMAIN } from '../../../shared/roles';
import AuthCard from './AuthCard';

type Mode = 'staff' | 'guest';

export default function AdminLogin() {
  const [mode, setMode] = useState<Mode>('staff');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const switchMode = (next: Mode) => {
    setMode(next);
    setErr(null);
    setPassword('');
  };

  const signIn = async (guest = false) => {
    setErr(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'azure',
        options: {
          scopes: 'email',
          // Gość (konto spoza domeny) wraca do narzędzi beta, bo do panelu i tak nie ma wstępu.
          redirectTo: `${globalThis.location.origin}${guest ? '/narzedzia' : '/admin'}`,
          queryParams: guest
            ? { prompt: 'select_account' }
            : { domain_hint: STAFF_DOMAIN, prompt: 'select_account' },
        },
      });
      if (error) {
        setErr(error.message);
        setLoading(false);
      }
      // Powodzenie: przeglądarka przechodzi na stronę logowania Microsoft.
    } catch (error) {
      setErr(getErrorMessage(error));
      setLoading(false);
    }
  };

  /** Logowanie gościa adresem i hasłem ustawionym przez super administratora. */
  const signInWithPassword = async () => {
    setErr(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        // Jeden komunikat dla złego adresu i złego hasła, żeby nie ujawniać, które konta istnieją.
        setErr('Nieprawidłowy adres e-mail lub hasło.');
        setLoading(false);
        return;
      }
      globalThis.location.assign('/narzedzia');
    } catch (error) {
      setErr(getErrorMessage(error));
      setLoading(false);
    }
  };

  if (mode === 'guest') {
    return (
      <AuthCard
        title="Logowanie gościa"
        heading="Logowanie gościa"
        onSubmit={(e) => {
          e.preventDefault();
          void signInWithPassword();
        }}
      >
        <p className="text-sm text-ink-muted">
          Dla osób zaproszonych do bety narzędzi, które nie mają konta @{STAFF_DOMAIN}. Hasło
          ustawia super administrator. Gość nie ma dostępu do panelu.
        </p>
        <div>
          <label htmlFor="guest-email" className="field-label">
            Adres e-mail
          </label>
          <input
            id="guest-email"
            type="email"
            className="input-text w-full"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="guest-password" className="field-label">
            Hasło
          </label>
          <input
            id="guest-password"
            type="password"
            className="input-text w-full"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={loading || !email.trim() || !password}
        >
          {loading ? 'Logowanie…' : 'Zaloguj'}
        </button>
        <button
          type="button"
          className="btn btn-secondary w-full"
          disabled={loading}
          onClick={() => void signIn(true)}
        >
          Zaloguj kontem Microsoft spoza domeny
        </button>
        <button
          type="button"
          className="btn btn-ghost w-full"
          disabled={loading}
          onClick={() => switchMode('staff')}
        >
          Wróć do logowania do panelu
        </button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Logowanie"
      heading="Logowanie do panelu"
      onSubmit={(e) => {
        e.preventDefault();
        void signIn();
      }}
    >
      <p className="text-sm text-ink-muted">
        Zaloguj się kontem Microsoft w domenie @{STAFF_DOMAIN}. Zakres dostępu zależy od roli
        nadanej przez super administratora.
      </p>
      {err && (
        <p className="field-error" role="alert">
          {err}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={loading}>
        {loading ? 'Przekierowanie…' : 'Zaloguj przez Microsoft'}
      </button>
      <p className="text-sm text-ink-muted">
        Masz zaproszenie do bety narzędzi, ale konto poza domeną @{STAFF_DOMAIN}?
      </p>
      <button
        type="button"
        className="btn btn-secondary w-full"
        disabled={loading}
        onClick={() => switchMode('guest')}
      >
        Zaloguj jako gość
      </button>
    </AuthCard>
  );
}
