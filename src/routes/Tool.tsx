import { useRef, useState } from 'react';
import { Link, useRoute, useSearch } from 'wouter';
import { FaArrowLeft, FaDownload, FaUpload } from 'react-icons/fa6';
import Seo from '../components/Seo';
import { useConfirm, useToast } from '../components/ui/Feedback';
import { getErrorMessage } from '../lib/utils/errors';
import { toCsv } from '../tools/csv';
import { frame } from '../tools/draw';
import { download, exportPdf, exportPng, exportSvg } from '../tools/export';
import { findTool } from '../tools/registry';
import { SLICES } from '../tools/slices';
import { fromJson, MAX_FILE_BYTES, toJson } from '../tools/storage';
import type { Tool as ToolDefinition } from '../tools/types';
import { FieldInput } from '../tools/ui/Editor';
import PathNav from '../tools/ui/PathNav';
import Preview from '../tools/ui/Preview';
import { useAvailableTools } from '../tools/ui/toolsAccessContext';
import { useToolStore } from '../tools/ui/useToolStore';
import { rows, slice, str } from '../tools/values';
import { findWorkflow } from '../tools/workflows';
import NotFound from './NotFound';

type View = 'form' | 'preview';

function Workspace({ tool }: Readonly<{ tool: ToolDefinition }>) {
  const names = [...tool.slices, 'meta'];
  const { store, own, update, replace, clear, restoreExample } = useToolStore(names);
  const [busy, setBusy] = useState(false);
  // Na małym ekranie formularz i podgląd są na osobnych zakładkach.
  const [view, setView] = useState<View>('form');
  // Zmiana całości danych (import, przykład, czyszczenie) buduje formularz od nowa.
  const [revision, setRevision] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const project = str(slice(store, 'meta').project);
  const drawing = frame(tool.draw(store), tool.name, project, tool.plain);
  const warnings = tool.check?.(store) ?? [];
  const fileName = () => `zaplon-${tool.id}-${new Date().toISOString().slice(0, 10)}`;
  const [primary = ''] = tool.slices;
  const title = SLICES[primary]?.title ?? tool.name;
  const hasOwn = tool.slices.some((name) => own.includes(name));
  const examples = hasOwn
    ? tool.slices.filter((name) => !own.includes(name)).map((name) => SLICES[name]?.title)
    : [];

  const exportImage = async (kind: 'pdf' | 'png' | 'svg') => {
    if (!svgRef.current) return;
    setBusy(true);
    try {
      if (kind === 'pdf') {
        await exportPdf(svgRef.current, fileName(), tool.name, tool.plain);
      } else {
        await (kind === 'png' ? exportPng : exportSvg)(svgRef.current, fileName());
      }
    } catch (error) {
      toast(getErrorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Plik jest większy niż 1 MB.');
      const data = fromJson(await file.text(), names);
      if (hasOwn && !(await confirm('Zastąpić bieżące dane zawartością pliku?'))) return;
      replace(data);
      setRevision((r) => r + 1);
      toast('Zaimportowano dane z pliku.', 'success');
    } catch (error) {
      toast(getErrorMessage(error), 'error');
    }
  };

  const runAction = async (action: NonNullable<ToolDefinition['actions']>[number]) => {
    if (action.confirm && !(await confirm(action.confirm))) return;
    const next = action.run(store, (name) => own.includes(name));
    if (typeof next === 'string') {
      toast(next, 'error');
      return;
    }
    replace(Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== store[k])));
    setRevision((r) => r + 1);
    toast('Zaktualizowano dane.', 'success');
  };

  const meta = SLICES.meta;
  const { drag, csv } = tool;
  const primaryButton = 'btn btn-primary px-4';
  const tab = (id: View, label: string) => (
    <button
      type="button"
      className={`btn flex-1 ${view === id ? 'btn-primary' : 'btn-ghost'}`}
      aria-pressed={view === id}
      onClick={() => setView(id)}
    >
      {label}
    </button>
  );

  return (
    <>
      <h1 className="section-title mt-4">{tool.name}</h1>
      <p className="lead mt-2 max-w-3xl">{tool.summary}</p>
      <p className="muted mt-2 max-w-3xl text-sm">{tool.howTo}</p>
      {tool.guide && (
        <details className="card mt-4 max-w-3xl p-4">
          <summary className="cursor-pointer py-1 font-heading text-lg font-semibold">
            Instrukcja krok po kroku
          </summary>
          <div className="mt-3 space-y-4 text-sm">
            {tool.guide.map((section) => (
              <section key={section.title}>
                <h2 className="font-semibold">{section.title}</h2>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </details>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pobierz">
          <span className="text-sm font-semibold" aria-hidden="true">
            Pobierz
          </span>
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => exportImage('pdf')}
          >
            <FaDownload aria-hidden="true" /> PDF
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => exportImage('png')}
          >
            <FaDownload aria-hidden="true" /> PNG
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => exportImage('svg')}
          >
            <FaDownload aria-hidden="true" /> SVG
          </button>
          {csv && (
            <button
              type="button"
              className={primaryButton}
              onClick={() =>
                download(
                  `${fileName()}.csv`,
                  new Blob([toCsv(csv(store))], { type: 'text/csv;charset=utf-8' }),
                )
              }
            >
              <FaDownload aria-hidden="true" /> CSV
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary px-4"
            onClick={() =>
              download(
                `${fileName()}.json`,
                new Blob([toJson(tool.id, store)], { type: 'application/json' }),
              )
            }
          >
            <FaDownload aria-hidden="true" /> JSON
          </button>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Dane">
          <button
            type="button"
            className="btn btn-ghost border px-4"
            onClick={() => fileRef.current?.click()}
          >
            <FaUpload aria-hidden="true" /> Importuj JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn btn-ghost px-4"
            onClick={async () => {
              if (
                own.includes(primary) &&
                !(await confirm(`Przywrócić przykład? Twoje dane „${title}” zostaną usunięte.`))
              )
                return;
              restoreExample([primary]);
              setRevision((r) => r + 1);
            }}
          >
            Przykład
          </button>
          <button
            type="button"
            className="btn btn-ghost text-danger px-4"
            onClick={async () => {
              if (
                await confirm(`Wyczyścić dane „${title}”?`, {
                  confirmLabel: 'Wyczyść',
                })
              ) {
                clear([primary]);
                setRevision((r) => r + 1);
              }
            }}
          >
            Wyczyść
          </button>
        </div>
      </div>

      {tool.actions && (
        <div className="mt-3 flex flex-wrap gap-2">
          {tool.actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="btn btn-secondary"
              onClick={() => void runAction(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      <p className="field-hint mt-3">
        Dane zapisują się tylko w tej przeglądarce i nie są wysyłane na serwer.
        {!hasOwn && ' Teraz widzisz przykład: zmień go albo wyczyść i wpisz swoje dane.'}
      </p>

      {examples.length > 0 && (
        <p className="mt-3 rounded-2xl border p-4 text-sm font-medium text-warning">
          Część danych to nadal przykład: {examples.join(', ')}. Uzupełnij je przed pobraniem pliku.
        </p>
      )}
      {warnings.length > 0 && (
        <ul
          className="mt-3 rounded-2xl border p-4 text-sm font-medium text-warning"
          aria-live="polite"
        >
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div
        className="mt-5 flex gap-1 rounded-full border p-1 lg:hidden"
        role="group"
        aria-label="Widok"
      >
        {tab('form', 'Formularz')}
        {tab('preview', 'Podgląd')}
      </div>

      <div className={`mt-4 lg:mt-6 lg:block ${view === 'preview' ? '' : 'hidden'}`}>
        <Preview
          drawing={drawing}
          svgRef={svgRef}
          label={`${tool.name}. Treść jest dostępna w formularzu.`}
          onMove={
            drag
              ? (id, x, y) => {
                  const { slice: name, field } = drag;
                  update(name, {
                    ...slice(store, name),
                    [field]: rows(slice(store, name)[field]).map((r) =>
                      r.id === id ? { ...r, x, y } : r,
                    ),
                  });
                }
              : undefined
          }
        />
      </div>

      <div
        key={revision}
        className={`card mt-4 space-y-6 p-4 md:p-8 lg:mt-8 lg:block ${view === 'form' ? '' : 'hidden'}`}
      >
        {meta?.fields.map((field) => (
          <FieldInput
            key={field.key}
            field={field}
            data={slice(store, 'meta')}
            store={store}
            onChange={(value) => update('meta', { ...slice(store, 'meta'), [field.key]: value })}
          />
        ))}
        {tool.slices.map((name, index) => {
          const definition = SLICES[name];
          if (!definition) return null;
          const data = slice(store, name);
          return (
            <details key={name} open={index === 0} className="border-t pt-5">
              <summary className="cursor-pointer py-1 font-heading text-xl font-semibold">
                {definition.title}
              </summary>
              {index > 0 && (
                <p className="field-hint mt-1">
                  Dane wspólne: zmiana obejmie też inne narzędzia, które z nich korzystają.
                </p>
              )}
              <div className="mt-4 grid gap-5 md:grid-cols-2">
                {definition.fields
                  .filter((field) => !field.showIf || field.showIf(data))
                  .map((field) => (
                    <FieldInput
                      key={field.key}
                      field={field}
                      data={data}
                      store={store}
                      expandExtra={tool.expandExtra}
                      onChange={(value) => update(name, { ...data, [field.key]: value })}
                    />
                  ))}
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}

export default function Tool() {
  const [, params] = useRoute('/narzedzia/:toolId');
  const { isEnabled, workflow } = useAvailableTools();
  const path = workflow(findWorkflow(new URLSearchParams(useSearch()).get('sciezka')));
  const tool = findTool(params?.toolId ?? '');
  if (!tool) return <NotFound />;
  if (!isEnabled(tool.id)) {
    return (
      <div className="container-max py-10">
        <Seo title="Narzędzie wyłączone | Fundacja „Zapłon”" noindex />
        <div className="card max-w-lg space-y-4 p-6">
          <h1 className="font-heading text-2xl font-semibold">To narzędzie jest wyłączone</h1>
          <p className="text-sm" role="status">
            Narzędzie „{tool.name}” zostało chwilowo wyłączone w wersji beta. Twoje dane zostają w
            przeglądarce.
          </p>
          <Link href="/narzedzia" className="btn btn-primary">
            Wszystkie narzędzia
          </Link>
        </div>
      </div>
    );
  }
  return (
    <>
      <Seo
        title={`${tool.name} | Narzędzia Fundacji „Zapłon”`}
        description={tool.summary}
        noindex
      />
      <div className="container-max py-6 md:py-10">
        <Link href="/narzedzia" className="link-quiet inline-flex items-center gap-2 py-2 text-sm">
          <FaArrowLeft aria-hidden="true" /> Wszystkie narzędzia
        </Link>
        {path && <PathNav path={path} toolId={tool.id} />}
        <Workspace key={tool.id} tool={tool} />
      </div>
    </>
  );
}
