import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Drawing } from '../types';

/** Rysuje czysty schemat (bez elementów edycji) poza ekranem i przekazuje go do eksportu. */
export async function withSvg(
  drawing: Drawing,
  handle: (svg: SVGSVGElement) => Promise<void>,
): Promise<void> {
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    flushSync(() =>
      root.render(<svg viewBox={`0 0 ${drawing.width} ${drawing.height}`}>{drawing.content}</svg>),
    );
    const svg = host.querySelector('svg');
    if (!svg) throw new Error('Nie udało się przygotować schematu do pobrania.');
    await handle(svg);
  } finally {
    root.unmount();
  }
}
