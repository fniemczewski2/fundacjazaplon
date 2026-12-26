import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { FaArrowLeft, FaPlus, FaXmark } from 'react-icons/fa6';
import Loader from '../../components/Loader';
import { useConfirm, useToast } from '../../components/ui/Feedback';
import Switch from '../../components/ui/Switch';
import { listStaff } from '../../lib/staff';
import { fetchToolsConfig, saveToolsConfig, setGuestPassword } from '../../lib/toolsAccess';
import CopyButton from '../../components/ui/CopyButton';
import { getErrorMessage } from '../../lib/utils/errors';
import {
  generatePassword,
  isGuestEmail,
  MAX_ALLOWED_EMAILS,
  MIN_GUEST_PASSWORD,
  parseEmails,
  validGuestPassword,
  type ToolsConfig,
} from '../../../shared/toolsAccess';
import { STAFF_DOMAIN } from '../../../shared/roles';
import { CATEGORIES, TOOLS } from '../../tools/registry';

const countDiff = (a: string[], b: string[]) =>
  a.filter((v) => !b.includes(v)).length + b.filter((v) => !a.includes(v)).length;

function changeCount(saved: ToolsConfig, draft: ToolsConfig): number {
  return (
    (saved.enabled === draft.enabled ? 0 : 1) +
    countDiff(saved.disabledTools, draft.disabledTools) +
    countDiff(saved.allowed, draft.allowed)
  );
}

export default function ToolsSettings() {
  const toast = useToast();
  const confirm = useConfirm();
  const [saved, setSaved] = useState<ToolsConfig | null>(null);
  const [draft, setDraft] = useState<ToolsConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [emailText, setEmailText] = useState('');
  const [emailError, setEmailError] = useState('');
  const [query, setQuery] = useState('');
  const [pwdFor, setPwdFor] = useState<string | null>(null);
  const [pwd, setPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdDone, setPwdDone] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    fetchToolsConfig()
      .then((config) => {
        if (!alive) return;
        setSaved(config);
        setDraft(config);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (alive) setLoadError(getErrorMessage(error, 'Nie udało się wczytać ustawień.'));
      });
    // Podpowiedzi: konta, które już się logowały (redaktorzy i osoby czekające na rolę). Brak podpowiedzi nie przeszkadza.
    listStaff()
      .then((list) => {
        if (!alive) return;
        const editors = list.staff.filter((m) => m.role === 'editor').map((m) => m.email);
        setSuggestions([...new Set([...editors, ...list.pending.map((p) => p.email)])]);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [attempt]);

  const changes = saved && draft ? changeCount(saved, draft) : 0;
  const dirty = changes > 0;

  // Ostrzeżenie przed zamknięciem karty z niezapisanymi zmianami.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    globalThis.addEventListener('beforeunload', warn);
    return () => globalThis.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = useCallback(
    (change: (config: ToolsConfig) => ToolsConfig) => setDraft((d) => (d ? change(d) : d)),
    [],
  );

  const setTools = (ids: string[], on: boolean) =>
    update((d) => {
      const rest = d.disabledTools.filter((id) => !ids.includes(id));
      return { ...d, disabledTools: on ? rest : [...rest, ...ids] };
    });

  const addEmails = (text: string) => {
    if (!draft) return;
    const { valid, invalid } = parseEmails(text);
    const merged = [...new Set([...draft.allowed, ...valid])].sort();
    if (merged.length > MAX_ALLOWED_EMAILS) {
      setEmailError(`Lista może mieć najwyżej ${MAX_ALLOWED_EMAILS} adresów.`);
      return;
    }
    setEmailError(
      invalid.length > 0 ? `Pominięto nieprawidłowe adresy: ${invalid.join(', ')}.` : '',
    );
    if (valid.length > 0) update((d) => ({ ...d, allowed: merged }));
    setEmailText(invalid.join(', '));
  };

  const save = async () => {
    if (!saved || !draft) return;
    if (
      saved.enabled &&
      !draft.enabled &&
      !(await confirm(
        'Wyłączyć betę? Narzędzia znikną dla wszystkich, także dla administratorów.',
        {
          confirmLabel: 'Wyłącz betę',
        },
      ))
    )
      return;
    setSaving(true);
    try {
      const next = await saveToolsConfig(draft);
      setSaved(next);
      setDraft(next);
      toast('Zapisano ustawienia narzędzi.', 'success');
    } catch (error) {
      toast(getErrorMessage(error, 'Nie udało się zapisać ustawień.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openPassword = (email: string) => {
    setPwdFor((current) => (current === email ? null : email));
    setPwd('');
    setPwdDone(false);
  };

  const applyPassword = async (email: string) => {
    if (!validGuestPassword(pwd)) return;
    if (
      !(await confirm(
        `Ustawić nowe hasło dla ${email}? Poprzednie hasło przestanie działać, a już otwarte sesje wygasną dopiero z czasem.`,
        { confirmLabel: 'Ustaw hasło' },
      ))
    )
      return;
    setPwdBusy(true);
    try {
      const result = await setGuestPassword(email, pwd);
      setPwdDone(true);
      toast(result.created ? 'Utworzono konto gościa.' : 'Zresetowano hasło gościa.', 'success');
    } catch (error) {
      toast(getErrorMessage(error, 'Nie udało się ustawić hasła.'), 'error');
    } finally {
      setPwdBusy(false);
    }
  };

  const q = query.trim().toLocaleLowerCase('pl');
  const enabledCount = useMemo(
    () => (draft ? TOOLS.filter((t) => !draft.disabledTools.includes(t.id)).length : 0),
    [draft],
  );

  let body: React.ReactNode;
  if (loadError) {
    body = (
      <div className="card space-y-4 p-6">
        <p role="alert">{loadError}</p>
        <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
          Spróbuj ponownie
        </button>
      </div>
    );
  } else if (!draft || !saved) {
    body = <Loader />;
  } else {
    const allIds = TOOLS.map((t) => t.id);
    const candidates = suggestions.filter((email) => !draft.allowed.includes(email)).slice(0, 12);
    body = (
      <>
        <section className="card space-y-2 p-5 md:p-6" aria-labelledby="beta-heading">
          <h2 id="beta-heading" className="font-heading text-xl font-semibold">
            Dostęp do bety
          </h2>
          <Switch
            checked={draft.enabled}
            onChange={(enabled) => update((d) => ({ ...d, enabled }))}
            title={draft.enabled ? 'Beta jest włączona' : 'Beta jest wyłączona'}
            hint={
              draft.enabled
                ? 'Narzędzia widzą administratorzy i osoby z listy poniżej. Pozostali widzą komunikat o braku dostępu.'
                : 'Narzędzia są ukryte dla wszystkich, także dla administratorów. Strona nie jest w menu ani w sitemap.'
            }
          />
          {saved.enabled && (
            <Link href="/narzedzia" className="link-accent inline-block py-1 text-sm">
              Otwórz narzędzia
            </Link>
          )}
        </section>

        <section className="card p-5 md:p-6" aria-labelledby="people-heading">
          <h2 id="people-heading" className="font-heading text-xl font-semibold">
            Osoby z dostępem ({draft.allowed.length})
          </h2>
          <p className="muted mt-1 text-sm">
            Administratorzy i super administratorzy mają dostęp zawsze, gdy beta jest włączona. Tu
            dodajesz pozostałe osoby, także z kontami spoza domeny @{STAFF_DOMAIN} (logują się przez
            przycisk dla gości na stronie logowania).
          </p>

          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              addEmails(emailText);
            }}
          >
            <label htmlFor="allowed-emails" className="field-label">
              Dodaj adresy e-mail
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <textarea
                id="allowed-emails"
                className="input-text min-h-12 flex-1"
                rows={2}
                value={emailText}
                onChange={(event) => setEmailText(event.target.value)}
                placeholder={`jan@${STAFF_DOMAIN}, anna@${STAFF_DOMAIN}`}
                aria-describedby="allowed-hint"
                aria-invalid={emailError ? true : undefined}
              />
              <button type="submit" className="btn btn-secondary" disabled={!emailText.trim()}>
                <FaPlus aria-hidden="true" /> Dodaj
              </button>
            </div>
            <p id="allowed-hint" className="field-hint">
              Możesz wkleić kilka adresów naraz, oddzielonych spacją, przecinkiem lub nową linią.
            </p>
            {emailError && (
              <p className="field-error" role="alert">
                {emailError}
              </p>
            )}
          </form>

          {candidates.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold">Konta, które już się logowały</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {candidates.map((email) => (
                  <li key={email}>
                    <button
                      type="button"
                      className="btn btn-ghost border text-sm"
                      onClick={() =>
                        update((d) => ({ ...d, allowed: [...d.allowed, email].sort() }))
                      }
                      aria-label={`Dodaj do listy: ${email}`}
                    >
                      <FaPlus aria-hidden="true" /> {email}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {draft.allowed.length === 0 ? (
            <p className="muted mt-5 text-sm" role="status">
              Lista jest pusta. Dostęp mają tylko administratorzy.
            </p>
          ) : (
            <ul className="mt-5 max-h-80 divide-y overflow-y-auto rounded-lg border">
              {draft.allowed.map((email) => (
                <li key={email} className="px-3 py-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-sm">{email}</span>
                    <div className="flex shrink-0 gap-1">
                      {isGuestEmail(email) && (
                        <button
                          type="button"
                          className="btn btn-ghost px-3 py-2 text-sm"
                          aria-expanded={pwdFor === email}
                          disabled={!saved?.allowed.includes(email)}
                          title={
                            saved?.allowed.includes(email)
                              ? undefined
                              : 'Najpierw zapisz zmiany na liście'
                          }
                          onClick={() => openPassword(email)}
                        >
                          Hasło
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost px-3 py-2 text-sm"
                        aria-label={`Odbierz dostęp: ${email}`}
                        onClick={() =>
                          update((d) => ({ ...d, allowed: d.allowed.filter((e) => e !== email) }))
                        }
                      >
                        <FaXmark aria-hidden="true" /> Usuń
                      </button>
                    </div>
                  </div>
                  {pwdFor === email && (
                    <form
                      className="mt-2 space-y-2 pb-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void applyPassword(email);
                      }}
                    >
                      <label htmlFor="guest-password" className="field-label">
                        Hasło gościa (min. {MIN_GUEST_PASSWORD} znaków)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="guest-password"
                          type="text"
                          className="input-text min-w-0 flex-1 font-mono"
                          autoComplete="off"
                          spellCheck={false}
                          value={pwd}
                          onChange={(event) => {
                            setPwd(event.target.value);
                            setPwdDone(false);
                          }}
                        />
                        {pwd && <CopyButton value={pwd} label="hasło" />}
                        <button
                          type="button"
                          className="btn btn-secondary text-sm"
                          onClick={() => {
                            setPwd(generatePassword());
                            setPwdDone(false);
                          }}
                        >
                          Generuj
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary text-sm"
                          disabled={!validGuestPassword(pwd) || pwdBusy}
                        >
                          {pwdBusy ? 'Zapisywanie…' : 'Ustaw hasło'}
                        </button>
                      </div>
                      <p className="field-hint" role="status">
                        {pwdDone
                          ? 'Hasło ustawione. Przekaż je gościowi bezpiecznym kanałem. Po zamknięciu tego pola nie da się go odczytać.'
                          : 'Hasło nie jest nigdzie zapisywane w postaci jawnej. Ustawienie nowego hasła zastępuje poprzednie.'}
                      </p>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 md:p-6" aria-labelledby="tools-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="tools-heading" className="font-heading text-xl font-semibold">
                Narzędzia
              </h2>
              <p className="muted text-sm" aria-live="polite">
                Włączone: {enabledCount} z {TOOLS.length}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-secondary text-sm"
                disabled={enabledCount === TOOLS.length}
                onClick={() => setTools(allIds, true)}
              >
                Włącz wszystkie
              </button>
              <button
                type="button"
                className="btn btn-secondary text-sm"
                disabled={enabledCount === 0}
                onClick={() => setTools(allIds, false)}
              >
                Wyłącz wszystkie
              </button>
            </div>
          </div>
          <p className="muted mt-2 text-sm">
            Wyłączone narzędzie znika z listy i ze ścieżek pracy. Dane zapisane przez użytkowników w
            ich przeglądarkach zostają.
          </p>

          <label htmlFor="settings-search" className="field-label mt-4">
            Szukaj narzędzia
          </label>
          <input
            id="settings-search"
            type="search"
            className="input-text max-w-md"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="np. RACI, budżet, samorząd"
          />

          {CATEGORIES.map((category) => {
            const inCategory = TOOLS.filter((t) => t.category === category.id);
            const shown = inCategory.filter((t) =>
              `${t.name} ${t.summary}`.toLocaleLowerCase('pl').includes(q),
            );
            if (shown.length === 0) return null;
            const ids = inCategory.map((t) => t.id);
            const on = inCategory.filter((t) => !draft.disabledTools.includes(t.id)).length;
            return (
              <section key={category.id} className="mt-6" aria-labelledby={`cat-${category.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <h3 id={`cat-${category.id}`} className="font-heading text-lg font-semibold">
                    {category.title}{' '}
                    <span className="muted text-sm font-normal">
                      ({on} z {inCategory.length})
                    </span>
                  </h3>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="btn btn-ghost px-3 py-2 text-sm"
                      disabled={on === inCategory.length}
                      onClick={() => setTools(ids, true)}
                      aria-label={`Włącz wszystkie w kategorii ${category.title}`}
                    >
                      Włącz grupę
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost px-3 py-2 text-sm"
                      disabled={on === 0}
                      onClick={() => setTools(ids, false)}
                      aria-label={`Wyłącz wszystkie w kategorii ${category.title}`}
                    >
                      Wyłącz grupę
                    </button>
                  </div>
                </div>
                <ul className="mt-1 divide-y">
                  {shown.map((tool) => (
                    <li key={tool.id}>
                      <Switch
                        checked={!draft.disabledTools.includes(tool.id)}
                        onChange={(value) => setTools([tool.id], value)}
                        title={tool.name}
                        hint={tool.summary}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </section>
      </>
    );
  }

  return (
    <div className="bg-surface-cool min-h-screen pb-28">
      <div className="container-max max-w-4xl space-y-6 py-8">
        <header>
          <Link href="/admin" className="link-quiet inline-flex items-center gap-2 py-2 text-sm">
            <FaArrowLeft aria-hidden="true" /> Panel
          </Link>
          <h1 className="section-title mt-2">Narzędzia (beta)</h1>
          <p className="lead mt-2 max-w-2xl">
            Decydujesz, kto widzi narzędzia i które z nich są włączone. Strona nie jest w menu ani w
            wyszukiwarkach.
          </p>
        </header>
        {body}
      </div>

      {dirty && saved && draft && (
        <section
          className="bg-surface-raised fixed inset-x-0 bottom-0 z-40 border-t shadow-lg"
          aria-label="Zapis zmian"
        >
          <div className="container-max flex max-w-4xl flex-wrap items-center gap-3 py-3">
            <p className="flex-1 text-sm font-semibold" role="status">
              Niezapisane zmiany: {changes}
            </p>
            <button
              type="button"
              className="btn btn-ghost border"
              disabled={saving}
              onClick={() => setDraft(saved)}
            >
              Odrzuć
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? 'Zapisywanie…' : 'Zapisz zmiany'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
