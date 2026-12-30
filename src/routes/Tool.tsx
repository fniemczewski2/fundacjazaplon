import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useRoute, useSearch } from 'wouter';
import {
  FaArrowLeft,
  FaCircleQuestion,
  FaDatabase,
  FaDownload,
  FaMinus,
  FaPlus,
  FaRotateLeft,
  FaRotateRight,
  FaTriangleExclamation,
} from 'react-icons/fa6';
import Seo from '../components/Seo';
import { useConfirm, useToast } from '../components/ui/Feedback';
import { getErrorMessage } from '../lib/utils/errors';
import { toCsv } from '../tools/csv';
import { frame } from '../tools/draw';
import { markStore } from '../tools/edit';
import { download, exportPdf, exportPng, exportSvg } from '../tools/export';
import { findTool } from '../tools/registry';
import { SLICES } from '../tools/slices';
import { fromJson, MAX_FILE_BYTES, toJson } from '../tools/storage';
import type { Tool as ToolDefinition } from '../tools/types';
import Canvas from '../tools/ui/Canvas';
import { FieldInput } from '../tools/ui/Editor';
import Menu from '../tools/ui/Menu';
import PathNav from '../tools/ui/PathNav';
import { withSvg } from '../tools/ui/renderSvg';
import { useAvailableTools } from '../tools/ui/toolsAccessContext';
import { useToolStore } from '../tools/ui/useToolStore';
import { slice, str } from '../tools/values';
import { findWorkflow } from '../tools/workflows';
import NotFound from './NotFound';

type Panel = 'guide' | 'warnings' | null;

function Workspace({ tool }: Readonly<{ tool: ToolDefinition }>) {
  const names = [...tool.slices, 'meta'];
  const { store, own, update, replace, clear, restoreExample, undo, redo, canUndo, canRedo } =
    useToolStore(names);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  // Zmiana całości danych (import, przykład, czyszczenie) buduje schemat i formularz od nowa.
  const [revision, setRevision] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const project = str(slice(store, 'meta').project);
  const drawing = useMemo(() => {
    const marked = markStore(store);
    return frame(tool.draw(marked), tool.name, str(slice(marked, 'meta').project), tool.plain);
  }, [store, tool]);
  const warnings = tool.check?.(store) ?? [];
  const fileName = () => `zaplon-${tool.id}-${new Date().toISOString().slice(0, 10)}`;
  const [primary = ''] = tool.slices;
  const title = SLICES[primary]?.title ?? tool.name;
  const hasOwn = tool.slices.some((name) => own.includes(name));
  const examples = hasOwn
    ? tool.slices.filter((name) => !own.includes(name)).map((name) => SLICES[name]?.title)
    : [];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      // W polach tekstowych działa cofanie przeglądarki.
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) undo();
      else if (key === 'y' || (key === 'z' && e.shiftKey)) redo();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  const exportImage = async (kind: 'pdf' | 'png' | 'svg') => {
    setBusy(true);
    try {
      const clean = frame(tool.draw(store), tool.name, project, tool.plain);
      await withSvg(clean, (svg) =>
        kind === 'pdf'
          ? exportPdf(svg, fileName(), tool.name, tool.plain)
          : (kind === 'png' ? exportPng : exportSvg)(svg, fileName()),
      );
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
  const { csv } = tool;
  const zoomBy = (step: number) =>
    setZoom(Math.min(2, Math.max(0.5, Math.round((scale + step) * 4) / 4)));
  const toggle = (id: NonNullable<Panel>) => setPanel((p) => (p === id ? null : id));
  const toolButton = 'btn btn-ghost min-w-11 px-3 text-sm';

  return (
    <>
      <h1 className="section-title mt-4">{tool.name}</h1>
      <p className="muted mt-2 max-w-3xl">{tool.summary}</p>

      {/* Pasek zostaje pod zwężonym nagłówkiem strony podczas przewijania schematu. */}
      <div
        role="toolbar"
        aria-label="Narzędzia schematu"
        className="card sticky top-16 z-30 mt-4 flex flex-wrap items-center gap-x-1 p-1"
      >
        <button
          type="button"
          className={toolButton}
          disabled={!canUndo}
          onClick={undo}
          aria-label="Cofnij"
          title="Cofnij (Ctrl+Z)"
        >
          <FaRotateLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          className={toolButton}
          disabled={!canRedo}
          onClick={redo}
          aria-label="Ponów"
          title="Ponów (Ctrl+Y)"
        >
          <FaRotateRight aria-hidden="true" />
        </button>
        <div
          className="hidden items-center border-l pl-1 md:flex"
          role="group"
          aria-label="Powiększenie"
        >
          <button
            type="button"
            className={toolButton}
            aria-label="Pomniejsz"
            onClick={() => zoomBy(-0.25)}
          >
            <FaMinus aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${toolButton} w-16`}
            title="Dopasuj do szerokości"
            aria-label={`Powiększenie ${Math.round(scale * 100)}%. Dopasuj do szerokości`}
            onClick={() => setZoom(null)}
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            className={toolButton}
            aria-label="Powiększ"
            onClick={() => zoomBy(0.25)}
          >
            <FaPlus aria-hidden="true" />
          </button>
        </div>
        <div className="ml-auto flex items-center">
          {warnings.length > 0 && (
            <button
              type="button"
              className={`${toolButton} text-warning`}
              aria-expanded={panel === 'warnings'}
              aria-label={`Uwagi: ${warnings.length}`}
              onClick={() => toggle('warnings')}
            >
              <FaTriangleExclamation aria-hidden="true" />
              <span className="hidden sm:inline">Uwagi</span> {warnings.length}
            </button>
          )}
          <button
            type="button"
            className={toolButton}
            aria-expanded={panel === 'guide'}
            aria-label="Instrukcja"
            onClick={() => toggle('guide')}
          >
            <FaCircleQuestion aria-hidden="true" />
            <span className="hidden sm:inline">Instrukcja</span>
          </button>
          <Menu
            label="Dane"
            icon={<FaDatabase aria-hidden="true" />}
            items={[
              {
                label: 'Zapisz kopię danych (JSON)',
                hint: 'Plik do ponownego wczytania',
                onSelect: () =>
                  download(
                    `${fileName()}.json`,
                    new Blob([toJson(tool.id, store)], { type: 'application/json' }),
                  ),
              },
              { label: 'Wczytaj dane (JSON)', onSelect: () => fileRef.current?.click() },
              {
                label: 'Pokaż przykład',
                onSelect: async () => {
                  if (
                    own.includes(primary) &&
                    !(await confirm(`Przywrócić przykład? Twoje dane „${title}” zostaną usunięte.`))
                  )
                    return;
                  restoreExample([primary]);
                  setRevision((r) => r + 1);
                },
              },
              {
                label: 'Wyczyść',
                danger: true,
                onSelect: async () => {
                  if (
                    await confirm(`Wyczyścić dane „${title}”?`, {
                      confirmLabel: 'Wyczyść',
                    })
                  ) {
                    clear([primary]);
                    setRevision((r) => r + 1);
                  }
                },
              },
            ]}
          />
          <Menu
            label="Pobierz"
            icon={<FaDownload aria-hidden="true" />}
            items={[
              ...(
                [
                  ['pdf', 'PDF', 'Do druku i wysłania'],
                  ['png', 'PNG', 'Obraz do dokumentu lub posta'],
                  ['svg', 'SVG', 'Grafika do dalszej edycji'],
                ] as const
              ).map(([kind, label, hint]) => ({
                label,
                hint,
                disabled: busy,
                onSelect: () => void exportImage(kind),
              })),
              ...(csv
                ? [
                    {
                      label: 'CSV',
                      hint: 'Dane do arkusza',
                      onSelect: () =>
                        download(
                          `${fileName()}.csv`,
                          new Blob([toCsv(csv(store))], { type: 'text/csv;charset=utf-8' }),
                        ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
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
      </div>

      {panel === 'guide' && (
        <section className="card mt-3 max-w-3xl space-y-4 p-4 text-sm" aria-label="Instrukcja">
          <p>{tool.howTo}</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Kliknij tekst na schemacie, żeby go zmienić. Tab przechodzi do następnego pola.</li>
            <li>Kliknij wybór, liczbę albo uchwyt pozycji, żeby otworzyć okienko z polami.</li>
            <li>Przeciągnij uchwyt, żeby zmienić kolejność albo kolumnę.</li>
            <li>
              Ctrl+Z cofa zmianę, Ctrl+Y ją przywraca. Historia działa do zamknięcia narzędzia.
            </li>
          </ul>
          {tool.guide?.map((section) => (
            <section key={section.title}>
              <h2 className="font-semibold">{section.title}</h2>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}
      {panel === 'warnings' && warnings.length > 0 && (
        <ul
          className="mt-3 list-disc rounded-2xl border p-4 pl-8 text-sm font-medium text-warning"
          aria-label="Uwagi"
        >
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {examples.length > 0 && (
        <p className="mt-3 rounded-2xl border p-4 text-sm font-medium text-warning">
          Część danych to nadal przykład: {examples.join(', ')}. Uzupełnij je przed pobraniem pliku.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="field-hint">
          {own.includes(primary)
            ? 'Kliknij element schematu, żeby go zmienić. Dane zapisują się tylko w tej przeglądarce.'
            : 'To przykład. Kliknij dowolny element, żeby go zmienić, albo zacznij od pustego schematu.'}
        </p>
        {!own.includes(primary) && (
          <button
            type="button"
            className="btn btn-ghost border px-4 text-sm"
            onClick={() => {
              clear([primary]);
              setRevision((r) => r + 1);
            }}
          >
            Zacznij od pustego
          </button>
        )}
        {tool.actions?.map((action) => (
          <button
            key={action.label}
            type="button"
            className="btn btn-ghost border px-4 text-sm"
            onClick={() => void runAction(action)}
          >
            {action.label}
          </button>
        ))}
      </div>

      <div className="mt-3">
        <Canvas
          key={revision}
          tool={tool}
          store={store}
          drawing={drawing}
          zoom={zoom}
          onScale={setScale}
          onChange={({ name, data }, tag) => update(name, data, tag)}
        />
      </div>

      <details className="card mt-6 p-4 md:px-8" key={`form-${revision}`}>
        <summary className="cursor-pointer py-2 font-heading text-lg font-semibold">
          Wszystkie pola
        </summary>
        <p className="field-hint">Te same dane w formularzu, wygodne z czytnikiem ekranu.</p>
        <div className="mt-4 space-y-6">
          {meta?.fields.map((field) => (
            <FieldInput
              key={field.key}
              field={field}
              data={slice(store, 'meta')}
              store={store}
              onChange={(value) =>
                update('meta', { ...slice(store, 'meta'), [field.key]: value }, `meta.${field.key}`)
              }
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
                        onChange={(value) =>
                          update(name, { ...data, [field.key]: value }, `${name}.${field.key}`)
                        }
                      />
                    ))}
                </div>
              </details>
            );
          })}
        </div>
      </details>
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
