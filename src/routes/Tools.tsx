import { useState } from 'react';
import { Link } from 'wouter';
import Page from '../components/Page';
import Seo from '../components/Seo';
import { CATEGORIES, findTool } from '../tools/registry';
import { ownSlices } from '../tools/storage';
import type { Category } from '../tools/types';
import ProjectBar from '../tools/ui/ProjectBar';
import { useAvailableTools } from '../tools/ui/toolsAccessContext';

const stepsLabel = (n: number) =>
  `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'kroki' : 'kroków'}`;

export default function Tools() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [own, setOwn] = useState(ownSlices);
  const { tools: TOOLS, workflows: WORKFLOWS } = useAvailableTools();
  const q = query.trim().toLocaleLowerCase('pl');
  const found = TOOLS.filter(
    (t) =>
      (!category || t.category === category) &&
      `${t.name} ${t.summary}`.toLocaleLowerCase('pl').includes(q),
  );

  return (
    <>
      <Seo
        title="Narzędzia | Fundacja „Zapłon”"
        description="Narzędzia do planowania projektów i pracy zespołowej. Wersja beta."
        noindex
      />
      <Page
        eyebrow="Wersja beta"
        title="Narzędzia"
        lead="Planuj projekty i pracuj z zespołem. Twoje dane nie opuszczają przeglądarki."
        illustration="zapalki"
      >
        <ProjectBar hasData={own.length > 0} onChanged={() => setOwn(ownSlices())} />

        {TOOLS.length === 0 && (
          <p className="card mt-12 p-5" role="status">
            Wszystkie narzędzia są teraz wyłączone. Włącz je w ustawieniach panelu.
          </p>
        )}

        {WORKFLOWS.length > 0 && (
          <section className="mt-12" aria-labelledby="paths-heading">
            <h2 id="paths-heading" className="font-heading text-2xl font-semibold">
              Ścieżki pracy
            </h2>
            <p className="muted mt-1">Nie wiesz, od czego zacząć? Wybierz zadanie.</p>
            <ul className="mt-5 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {WORKFLOWS.map((path) => (
                <li key={path.id} className="card p-5">
                  <h3 className="font-heading text-lg font-semibold">{path.name}</h3>
                  <p className="muted mt-1 text-sm">{path.summary}</p>
                  <Link
                    href={`/narzedzia/${path.steps[0]?.tool}?sciezka=${path.id}`}
                    className="btn btn-secondary mt-4 w-full"
                    aria-label={`Rozpocznij ścieżkę: ${path.name}`}
                  >
                    Rozpocznij
                  </Link>
                  <details className="mt-3">
                    <summary className="cursor-pointer py-1 text-sm font-semibold">
                      Pokaż {stepsLabel(path.steps.length)}
                    </summary>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                      {path.steps.map((step) => (
                        <li key={step.tool}>
                          <Link
                            href={`/narzedzia/${step.tool}?sciezka=${path.id}`}
                            className="link-quiet"
                          >
                            {findTool(step.tool)?.name}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}

        {TOOLS.length > 0 && (
          <section className="mt-12" aria-labelledby="all-heading">
            <h2 id="all-heading" className="font-heading text-2xl font-semibold">
              Wszystkie narzędzia ({TOOLS.length})
            </h2>
            <label htmlFor="tool-search" className="field-label mt-4">
              Szukaj narzędzia
            </label>
            <input
              id="tool-search"
              type="search"
              className="input-text max-w-md"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="np. RACI, budżet, diagnoza"
            />
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Kategoria">
              {[
                { id: '' as const, title: 'Wszystkie' },
                ...CATEGORIES.filter((c) => TOOLS.some((t) => t.category === c.id)),
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`btn text-sm ${category === c.id ? 'btn-primary' : 'btn-ghost border'}`}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.title}
                </button>
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              Liczba narzędzi: {found.length}
            </p>
            {found.length === 0 && (
              <p className="muted mt-8">
                Brak narzędzi pasujących do wyszukiwania. Zmień hasło lub kategorię.
              </p>
            )}

            {CATEGORIES.map((c) => {
              const tools = found.filter((t) => t.category === c.id);
              if (!tools.length) return null;
              return (
                <div key={c.id} className="mt-8">
                  <h3 className="font-heading text-xl font-semibold">{c.title}</h3>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {tools.map((tool) => (
                      <li key={tool.id}>
                        <Link
                          href={`/narzedzia/${tool.id}`}
                          className="card card-interactive block h-full p-5"
                        >
                          <h4 className="font-heading text-lg leading-snug font-semibold">
                            {tool.name}
                          </h4>
                          <p className="muted mt-1.5 text-sm leading-relaxed">{tool.summary}</p>
                          {own.includes(tool.slices[0] ?? '') && (
                            <span className="badge mt-3">Masz tu dane</span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}
      </Page>
    </>
  );
}
