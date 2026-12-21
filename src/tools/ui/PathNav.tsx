import { FaArrowLeft, FaArrowRight } from 'react-icons/fa6';
import { Link, useLocation } from 'wouter';
import { findTool } from '../registry';
import type { Workflow } from '../workflows';

/** Pasek ścieżki pracy: bieżący krok, poprzedni i następny. */
export default function PathNav({ path, toolId }: Readonly<{ path: Workflow; toolId: string }>) {
  const [, navigate] = useLocation();
  const index = path.steps.findIndex((s) => s.tool === toolId);
  const step = path.steps[index];
  if (!step) return null;
  const href = (tool: string) => `/narzedzia/${tool}?sciezka=${path.id}`;
  const previous = path.steps[index - 1];
  const next = path.steps[index + 1];

  return (
    <nav className="card panel-cool mt-4 p-4" aria-label={`Ścieżka: ${path.name}`}>
      <p className="text-sm font-semibold">
        {path.name}: krok {index + 1} z {path.steps.length}
      </p>
      <p className="muted mt-1 text-sm">{step.why}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor="path-step" className="sr-only">
          Przejdź do kroku
        </label>
        <select
          id="path-step"
          className="input-select px-3 py-2 text-sm sm:max-w-sm"
          value={toolId}
          onChange={(e) => navigate(href(e.target.value))}
        >
          {path.steps.map((s, i) => (
            <option key={s.tool} value={s.tool}>
              {i + 1}. {findTool(s.tool)?.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2 sm:ml-auto">
          {previous && (
            <Link href={href(previous.tool)} className="btn btn-ghost flex-1 border">
              <FaArrowLeft aria-hidden="true" /> Wstecz
            </Link>
          )}
          {next && (
            <Link href={href(next.tool)} className="btn btn-primary flex-1">
              Dalej <FaArrowRight aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
