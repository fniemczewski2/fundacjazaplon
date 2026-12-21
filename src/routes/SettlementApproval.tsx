import { useEffect, useState } from 'react';
import { FaArrowUpRightFromSquare } from 'react-icons/fa6';
import Loader from '../components/Loader';
import Page from '../components/Page';
import Seo from '../components/Seo';
import CopyButton from '../components/ui/CopyButton';
import { formatPln } from '../lib/settlementsAdmin';
import { getErrorMessage } from '../lib/utils/errors';
import {
  decideApproval,
  getApproval,
  getApprovalFileUrl,
  type ApprovalRequest,
} from '../lib/settlements';

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'closed' }
  | { kind: 'open'; request: ApprovalRequest }
  | { kind: 'done'; outcome: 'approved' | 'rejected' };

const LABEL = 'muted text-xs tracking-wide uppercase';

/**
 * Strona osoby zatwierdzającej rozliczenie. Dostęp wyłącznie przez podpisany link z wiadomości e-mail
 * (bez logowania); widok nie zawiera numeru konta wnioskodawcy.
 */
export default function SettlementApproval() {
  const [token] = useState(() => new URLSearchParams(globalThis.location.search).get('t') ?? '');
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | 'file' | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let alive = true;
    if (!token) {
      setView({
        kind: 'error',
        message: 'Brak linku do zgłoszenia. Użyj linku z wiadomości e-mail.',
      });
      return;
    }
    getApproval(token)
      .then((data) => {
        if (!alive) return;
        setView(
          data.open && data.request ? { kind: 'open', request: data.request } : { kind: 'closed' },
        );
      })
      .catch((error: unknown) => {
        if (alive)
          setView({
            kind: 'error',
            message: getErrorMessage(error, 'Nie udało się wczytać zgłoszenia.'),
          });
      });
    return () => {
      alive = false;
    };
  }, [token]);

  const decide = async (decision: 'approve' | 'reject') => {
    if (busy) return;
    const text = note.trim();
    if (decision === 'reject' && text.length < 3) {
      setNoteError('Podaj powód odrzucenia (min. 3 znaki). Zobaczy go wnioskodawca.');
      return;
    }
    setBusy(decision);
    setActionError('');
    try {
      const result = await decideApproval(token, decision, text);
      setView({ kind: 'done', outcome: result.outcome });
    } catch (error) {
      const message = getErrorMessage(error, 'Nie udało się zapisać decyzji.');
      // 409: ktoś już zdecydował (inna osoba zatwierdzająca lub administrator).
      if (message.includes('już rozpatrzone')) setView({ kind: 'closed' });
      else setActionError(message);
    } finally {
      setBusy(null);
    }
  };

  const openInvoice = async () => {
    if (busy) return;
    // Okno otwieramy synchronicznie z kliknięcia - po `await` blokują je przeglądarki.
    const popup = globalThis.open('about:blank', '_blank');
    setBusy('file');
    setActionError('');
    try {
      const url = await getApprovalFileUrl(token);
      if (popup) {
        popup.opener = null;
        popup.location.href = url;
      } else {
        setActionError('Przeglądarka zablokowała nowe okno. Zezwól na wyskakujące okna.');
      }
    } catch (error) {
      popup?.close();
      setActionError(getErrorMessage(error, 'Nie udało się otworzyć faktury.'));
    } finally {
      setBusy(null);
    }
  };

  let body: React.ReactNode;
  if (view.kind === 'loading') {
    body = <Loader />;
  } else if (view.kind === 'error') {
    body = (
      <p role="alert" className="card p-6">
        {view.message}
      </p>
    );
  } else if (view.kind === 'closed') {
    body = (
      <output className="card block p-6">
        <p className="font-heading text-xl font-semibold">Zgłoszenie jest już rozpatrzone</p>
        <p className="muted mt-2">Nie trzeba podejmować dalszych działań. Dziękujemy.</p>
      </output>
    );
  } else if (view.kind === 'done') {
    body = (
      <output className="card block p-6">
        <p className="font-heading text-xl font-semibold">
          {view.outcome === 'approved' ? 'Zgłoszenie zatwierdzone' : 'Zgłoszenie odrzucone'}
        </p>
        <p className="muted mt-2">
          {view.outcome === 'approved'
            ? 'Przekazaliśmy je do rozpatrzenia w fundacji. Dziękujemy.'
            : 'Poinformowaliśmy wnioskodawcę o odrzuceniu i podanym powodzie. Dziękujemy.'}
        </p>
      </output>
    );
  } else {
    const { request } = view;
    const fullName = `${request.firstName} ${request.lastName}`;
    body = (
      <section className="card space-y-6 p-6 md:p-8" aria-label="Zgłoszenie do zatwierdzenia">
        <dl className="grid gap-y-4">
          <div>
            <dt className={LABEL}>Wnioskodawca</dt>
            <dd className="mt-1 font-semibold">{fullName}</dd>
          </div>
          {request.project && (
            <div>
              <dt className={LABEL}>Projekt</dt>
              <dd className="mt-1">{request.project}</dd>
            </div>
          )}
          <div>
            <dt className={LABEL}>Kwota brutto</dt>
            <dd className="mt-1 font-heading text-2xl font-semibold tabular-nums">
              {formatPln(request.amountGrosze)}
            </dd>
          </div>
          <div>
            <dt className={LABEL}>Cel wydatku</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words">{request.purpose}</dd>
          </div>
          <div>
            <dt className={LABEL}>Faktura</dt>
            <dd className="mt-1 flex min-h-8 items-center gap-1 text-sm">
              {request.kind === 'pdf' ? (
                <button
                  type="button"
                  onClick={openInvoice}
                  disabled={busy === 'file'}
                  className="link-accent inline-flex items-center gap-2 underline"
                >
                  {busy === 'file' ? 'Otwieramy…' : 'Otwórz fakturę (PDF)'}
                  <FaArrowUpRightFromSquare aria-hidden="true" className="size-3" />
                </button>
              ) : (
                <>
                  <span className="font-mono break-all">{request.ksef}</span>
                  {request.ksef && <CopyButton value={request.ksef} label="numer KSeF faktury" />}
                </>
              )}
            </dd>
          </div>
          {request.expiresAt && (
            <div>
              <dt className={LABEL}>Link ważny do</dt>
              <dd className="mt-1 text-sm">
                {new Date(request.expiresAt).toLocaleDateString('pl-PL')}
              </dd>
            </div>
          )}
        </dl>

        <div>
          <label htmlFor="approval-note" className="field-label">
            Uwagi lub powód odrzucenia
          </label>
          <textarea
            id="approval-note"
            rows={4}
            maxLength={1000}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setNoteError('');
            }}
            aria-invalid={noteError ? true : undefined}
            aria-describedby="approval-note-hint"
            className="input-textarea"
          />
          <p id="approval-note-hint" className="field-hint mt-1">
            Przy odrzuceniu powód jest wymagany i trafia do wnioskodawcy. Przy zatwierdzeniu uwagi
            są opcjonalne.
          </p>
          {noteError && (
            <p role="alert" className="field-error mt-1">
              {noteError}
            </p>
          )}
        </div>

        {actionError && (
          <p role="alert" className="field-error">
            {actionError}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy !== null}
            onClick={() => decide('approve')}
          >
            {busy === 'approve' ? 'Zapisujemy…' : 'Zatwierdź'}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy !== null}
            onClick={() => decide('reject')}
          >
            {busy === 'reject' ? 'Zapisujemy…' : 'Odrzuć'}
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <Seo
        title="Zatwierdzenie rozliczenia | Fundacja „Zapłon”"
        description="Decyzja w sprawie rozliczenia faktury."
        noindex
      />
      <Page
        eyebrow="Dla zespołu"
        title="Zatwierdzenie rozliczenia"
        lead="Sprawdź zgłoszenie i zdecyduj, czy może trafić do rozpatrzenia przez fundację."
        illustration="koperta"
        width="prose"
      >
        {body}
      </Page>
    </>
  );
}
