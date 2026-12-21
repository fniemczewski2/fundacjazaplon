import { useEffect, useId, useState } from 'react';
import { FaChevronDown, FaPlus, FaXmark } from 'react-icons/fa6';
import Loader from '../../components/Loader';
import { useConfirm, useToast } from '../../components/ui/Feedback';
import Switch from '../../components/ui/Switch';
import { fetchSettlementSettings, saveSettlementSettings } from '../../lib/settlementsAdmin';
import { getErrorMessage } from '../../lib/utils/errors';
import {
  MAX_APPROVERS,
  MAX_NOTIFY_EMAILS,
  MAX_PROJECTS,
  PROJECT_NAME_MAX,
  PROJECT_NAME_MIN,
  findProject,
  parseAnyEmails,
  type SettlementProject,
  type SettlementSettings,
} from '../../../shared/settlementApproval';

const sameSettings = (a: SettlementSettings, b: SettlementSettings) =>
  JSON.stringify(a) === JSON.stringify(b);

type EmailListProps = {
  label: string;
  hint: string;
  emails: string[];
  max: number;
  onChange: (emails: string[]) => void;
  placeholder?: string;
};

/** Lista adresów e-mail (dowolna domena): dodawanie wielu naraz, usuwanie pojedynczo. */
function EmailList({ label, hint, emails, max, onChange, placeholder }: Readonly<EmailListProps>) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const add = () => {
    const { valid, invalid } = parseAnyEmails(text);
    const merged = [...new Set([...emails, ...valid])];
    if (merged.length > max) {
      setError(`Najwyżej ${max} adresów.`);
      return;
    }
    setError(invalid.length > 0 ? `Pominięto nieprawidłowe adresy: ${invalid.join(', ')}` : '');
    if (valid.length > 0) onChange(merged);
    setText(invalid.join(', '));
  };

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="off"
          className="input-text flex-1"
          value={text}
          placeholder={placeholder ?? 'adres@example.com'}
          aria-describedby={`${id}-hint`}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-secondary" disabled={!text.trim()} onClick={add}>
          <FaPlus aria-hidden="true" /> Dodaj
        </button>
      </div>
      <p id={`${id}-hint`} className="field-hint mt-1">
        {hint}
      </p>
      {error && (
        <p role="alert" className="field-error mt-1">
          {error}
        </p>
      )}
      {emails.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {emails.map((email) => (
            <li
              key={email}
              className="inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-3 text-sm"
            >
              <span className="break-all">{email}</span>
              <button
                type="button"
                className="btn btn-ghost px-2 py-1"
                aria-label={`Usuń adres: ${email}`}
                onClick={() => onChange(emails.filter((e) => e !== email))}
              >
                <FaXmark aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ustawienia rozliczeń: zatwierdzanie automatyczne, adresy powiadomień, projekty i osoby zatwierdzające. */
export default function SettlementSettingsPanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<SettlementSettings | null>(null);
  const [draft, setDraft] = useState<SettlementSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [newProject, setNewProject] = useState('');
  const [projectError, setProjectError] = useState('');
  const panelId = useId();
  const projectInputId = useId();

  useEffect(() => {
    let alive = true;
    fetchSettlementSettings()
      .then((settings) => {
        if (!alive) return;
        setSaved(settings);
        setDraft(settings);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (alive) setLoadError(getErrorMessage(error, 'Nie udało się wczytać ustawień.'));
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const dirty = saved && draft ? !sameSettings(saved, draft) : false;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    globalThis.addEventListener('beforeunload', warn);
    return () => globalThis.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (change: (settings: SettlementSettings) => SettlementSettings) =>
    setDraft((d) => (d ? change(d) : d));

  const setProject = (index: number, project: SettlementProject) =>
    update((d) => ({ ...d, projects: d.projects.map((p, i) => (i === index ? project : p)) }));

  const addProject = () => {
    if (!draft) return;
    const name = newProject.trim().replaceAll(/\s+/g, ' ');
    if (name.length < PROJECT_NAME_MIN || name.length > PROJECT_NAME_MAX) {
      setProjectError(
        `Nazwa projektu musi mieć od ${PROJECT_NAME_MIN} do ${PROJECT_NAME_MAX} znaków.`,
      );
      return;
    }
    if (findProject(name, draft.projects)) {
      setProjectError(
        'Projekt o takiej nazwie już istnieje (wielkość liter i polskie znaki nie mają znaczenia).',
      );
      return;
    }
    if (draft.projects.length >= MAX_PROJECTS) {
      setProjectError(`Najwyżej ${MAX_PROJECTS} projektów.`);
      return;
    }
    setProjectError('');
    setNewProject('');
    update((d) => ({
      ...d,
      projects: [...d.projects, { name, approvers: [] }].sort((a, b) =>
        a.name.localeCompare(b.name, 'pl'),
      ),
    }));
  };

  const save = async () => {
    if (!draft || !saved) return;
    if (
      !draft.autoApprove &&
      draft.projects.length === 0 &&
      !(await confirm(
        'Zatwierdzanie automatyczne jest wyłączone, ale nie ma żadnego projektu. Każde zgłoszenie trafi od razu do administratora (z ostrzeżeniem o nierozpoznanym projekcie). Zapisać?',
        { confirmLabel: 'Zapisz' },
      ))
    )
      return;
    setSaving(true);
    try {
      const next = await saveSettlementSettings(draft);
      setSaved(next);
      setDraft(next);
      toast('Zapisano ustawienia rozliczeń.', 'success');
    } catch (error) {
      toast(getErrorMessage(error, 'Nie udało się zapisać ustawień.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const summary = draft
    ? `${draft.autoApprove ? 'Zatwierdzanie automatyczne' : 'Zatwierdzanie przez osoby przypisane do projektów'}, powiadomienia: ${draft.notifyEmails.length}, projekty: ${draft.projects.length}`
    : '';

  let body: React.ReactNode;
  if (loadError) {
    body = (
      <div className="space-y-4">
        <p role="alert">{loadError}</p>
        <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
          Spróbuj ponownie
        </button>
      </div>
    );
  } else if (!draft) {
    body = <Loader />;
  } else {
    body = (
      <div className="space-y-8">
        <Switch
          checked={draft.autoApprove}
          onChange={(autoApprove) => update((d) => ({ ...d, autoApprove }))}
          title={
            draft.autoApprove
              ? 'Zatwierdzaj automatycznie: włączone'
              : 'Zatwierdzaj automatycznie: wyłączone'
          }
          hint={
            draft.autoApprove
              ? 'Formularz nie pyta o projekt. Każde zgłoszenie trafia od razu do administratora.'
              : 'Formularz pyta o nazwę projektu. Jeśli projekt ma osoby zatwierdzające, zgłoszenie trafia do administratora dopiero po ich akceptacji.'
          }
        />

        <EmailList
          label={`Adresy powiadomień o nowych rozliczeniach (${draft.notifyEmails.length})`}
          hint="Wiadomość (imię i nazwisko, kwota, cel, link do panelu) wysyłamy, gdy zgłoszenie trafia do administratora. Dowolna domena. Bez adresów nie wysyłamy nic."
          emails={draft.notifyEmails}
          max={MAX_NOTIFY_EMAILS}
          onChange={(notifyEmails) => update((d) => ({ ...d, notifyEmails }))}
        />

        <section aria-labelledby={`${panelId}-projects`}>
          <h3 id={`${panelId}-projects`} className="font-heading text-lg font-semibold">
            Projekty i osoby zatwierdzające ({draft.projects.length})
          </h3>
          <p className="muted mt-1 text-sm">
            {draft.autoApprove
              ? 'Przy włączonym zatwierdzaniu automatycznym lista nie jest używana, ale można ją przygotować wcześniej. '
              : ''}
            Wystarczy decyzja jednej osoby; pierwsza decyzja rozstrzyga. Osoba zatwierdzająca może
            mieć adres w dowolnej domenie. Projekt bez osób zatwierdzających przekazuje zgłoszenia
            od razu administratorowi. Link w wiadomości jest ważny 14 dni, przypomnienie wysyłamy po
            3 dniach.
          </p>

          <div className="mt-4">
            <label htmlFor={projectInputId} className="field-label">
              Nowy projekt
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <input
                id={projectInputId}
                type="text"
                className="input-text flex-1"
                maxLength={PROJECT_NAME_MAX}
                value={newProject}
                aria-invalid={projectError ? true : undefined}
                onChange={(e) => {
                  setNewProject(e.target.value);
                  setProjectError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addProject();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!newProject.trim()}
                onClick={addProject}
              >
                <FaPlus aria-hidden="true" /> Dodaj projekt
              </button>
            </div>
            {projectError && (
              <p role="alert" className="field-error mt-1">
                {projectError}
              </p>
            )}
          </div>

          {draft.projects.length === 0 ? (
            <p className="muted mt-4 text-sm" role="status">
              Brak projektów.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {draft.projects.map((project, index) => (
                <li key={project.name} className="space-y-3 rounded-2xl border p-4 panel-cool">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-semibold break-words">{project.name}</p>
                    <button
                      type="button"
                      className="btn btn-ghost px-3 py-2 text-sm"
                      aria-label={`Usuń projekt: ${project.name}`}
                      onClick={() =>
                        update((d) => ({
                          ...d,
                          projects: d.projects.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      <FaXmark aria-hidden="true" /> Usuń projekt
                    </button>
                  </div>
                  <EmailList
                    label={`Osoby zatwierdzające: ${project.name}`}
                    hint={
                      project.approvers.length === 0
                        ? 'Brak osób: zgłoszenia tego projektu trafiają od razu do administratora.'
                        : 'Każda z tych osób dostaje wiadomość z linkiem do decyzji.'
                    }
                    emails={project.approvers}
                    max={MAX_APPROVERS}
                    onChange={(approvers) => setProject(index, { ...project, approvers })}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!dirty || saving}
            onClick={save}
          >
            {saving ? 'Zapisujemy…' : 'Zapisz ustawienia'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!dirty || saving}
            onClick={() => setDraft(saved)}
          >
            Cofnij zmiany
          </button>
          <p className="muted text-sm" role="status">
            {dirty ? 'Masz niezapisane zmiany.' : 'Wszystkie zmiany zapisane.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="card mb-8" aria-label="Ustawienia rozliczeń">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 p-5 text-left md:p-6"
      >
        <span className="min-w-0">
          <span className="font-heading block text-xl font-semibold">Ustawienia rozliczeń</span>
          <span className="muted block text-sm">
            {summary || 'Zatwierdzanie, powiadomienia, projekty'}
            {dirty ? ' (niezapisane zmiany)' : ''}
          </span>
        </span>
        <FaChevronDown
          aria-hidden="true"
          className={`shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div id={panelId} hidden={!open} className="border-t p-5 md:p-6">
        {body}
      </div>
    </section>
  );
}
