import { useRef, useState, type Ref } from 'react';
import type { Drawing } from '../types';

type Props = {
  drawing: Drawing;
  label: string;
  svgRef: Ref<SVGSVGElement>;
  onMove?: (id: string, x: number, y: number) => void;
};

type Drag = { id: string; fromX: number; fromY: number; x: number; y: number };

/** Podgląd jest tym samym SVG, który trafia do eksportu. */
export default function Preview({ drawing, label, svgRef, onMove }: Readonly<Props>) {
  // `null` = dopasowanie do szerokości; liczba = powiększenie względem rozmiaru eksportu.
  const [zoom, setZoom] = useState<number | null>(null);
  const zoomBy = (step: number) =>
    setZoom((z) => Math.min(2, Math.max(0.5, Math.round(((z ?? 1) + (z ? step : 0)) * 4) / 4)));
  const drag = useRef<Drag | null>(null);

  const point = (svg: SVGSVGElement, clientX: number, clientY: number) => {
    const matrix = svg.getScreenCTM();
    return matrix ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()) : null;
  };

  return (
    <div>
      <div
        className="mb-2 flex items-center justify-end gap-1"
        role="group"
        aria-label="Powiększenie"
      >
        <button
          type="button"
          className="btn btn-ghost px-4 text-sm"
          aria-pressed={zoom === null}
          onClick={() => setZoom(null)}
        >
          Dopasuj
        </button>
        <button
          type="button"
          className="btn btn-ghost px-4"
          aria-label="Pomniejsz"
          onClick={() => zoomBy(-0.25)}
        >
          −
        </button>
        <span className="w-12 text-center text-sm font-semibold" aria-live="polite">
          {zoom === null ? 'auto' : `${zoom * 100}%`}
        </span>
        <button
          type="button"
          className="btn btn-ghost px-4"
          aria-label="Powiększ"
          onClick={() => zoomBy(0.25)}
        >
          +
        </button>
      </div>
      {/* Fokus na przewijanym obszarze umożliwia przewijanie klawiaturą (WCAG 2.1.1). */}
      <div
        className="max-h-[75vh] overflow-auto rounded-2xl border bg-white"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="region"
        aria-label="Podgląd diagramu"
      >
        <svg
          ref={svgRef}
          role="img"
          aria-label={label}
          viewBox={`0 0 ${drawing.width} ${drawing.height}`}
          className="mx-auto block h-auto"
          style={
            zoom === null
              ? { width: '100%', maxWidth: drawing.width }
              : { width: drawing.width * zoom, maxWidth: 'none' }
          }
          onPointerDown={(e) => {
            if (!onMove || e.button !== 0 || !(e.target instanceof Element)) return;
            const node = e.target.closest<SVGGElement>('[data-drag]');
            const from = point(e.currentTarget, e.clientX, e.clientY);
            if (!node?.dataset.drag || !from) return;
            drag.current = {
              id: node.dataset.drag,
              fromX: from.x,
              fromY: from.y,
              x: Number(node.dataset.x),
              y: Number(node.dataset.y),
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            const to = d && point(e.currentTarget, e.clientX, e.clientY);
            if (!d || !to) return;
            onMove?.(
              d.id,
              Math.max(1, Math.round(d.x + to.x - d.fromX)),
              Math.max(1, Math.round(d.y + to.y - d.fromY)),
            );
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {drawing.content}
        </svg>
      </div>
    </div>
  );
}
