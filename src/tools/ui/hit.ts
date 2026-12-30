import { rowPath } from '../marks';
import type { Rect } from './Popover';

/** Element schematu pod wskaźnikiem i dane, do których się odnosi. */
export type Hit = {
  /** Element, przy którym otwiera się edycja. */
  element: SVGGraphicsElement;
  /** Pola tekstowe pokazane w tym elemencie. */
  paths: string[];
  /** Pole wyboru albo liczba spoza listy tekstów. */
  field?: string;
  row?: string;
  /** Nagłówek kolumny tabeli i wiersz, który ją tworzy (macierze). */
  head: string;
  column?: string;
};

const EDIT = '[data-edit]';
const attr = (el: Element | null | undefined, name: string) => el?.getAttribute(name) || undefined;
const pathsOf = (elements: Iterable<Element>) => [
  ...new Set([...elements].flatMap((el) => (attr(el, 'data-edit') ?? '').split(' '))),
];

const contains = (box: DOMRect, inner: DOMRect) => {
  const x = inner.left + inner.width / 2;
  const y = inner.top + inner.height / 2;
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
};

/** Teksty leżące na prostokącie tego samego elementu (węzły drzew, kroki). */
const textsOn = (rect: Element): Element[] => {
  const box = rect.getBoundingClientRect();
  return [...(rect.parentElement?.querySelectorAll(`:scope > ${EDIT}`) ?? [])].filter((el) =>
    contains(box, el.getBoundingClientRect()),
  );
};

export function hitAt(target: Element): Hit | null {
  const own = target.closest(EDIT);
  const cell = target.closest('[data-cell]');
  const card = target.closest('[data-card]');
  let edits: Element[] = [];
  if (own) edits = [own];
  else if (cell) edits = [...cell.querySelectorAll(EDIT)];
  else if (card) edits = [...card.querySelectorAll(EDIT)];
  else if (target instanceof SVGRectElement) edits = textsOn(target);
  let paths = pathsOf(edits);
  const row = paths.map(rowPath).find(Boolean) ?? attr(target.closest('[data-row]'), 'data-row');
  // Kliknięcie w kartę obok tekstu: jedno pole edytujemy od razu, wiele wymaga wskazania.
  if (!own && card && paths.length > 1) {
    if (!attr(card, 'data-row')) return null;
    paths = [];
  }
  const field = attr(target.closest('[data-field]'), 'data-field');
  if (!paths.length && !field && !row) return null;
  return {
    element: (own ?? cell ?? card ?? edits[0] ?? target) as SVGGraphicsElement,
    paths,
    field,
    row,
    head: attr(cell, 'data-head') ?? '',
    column: attr(cell, 'data-column'),
  };
}

export const relative = (box: DOMRect, origin: DOMRect): Rect => ({
  left: box.left - origin.left,
  top: box.top - origin.top,
  width: box.width,
  height: box.height,
});

/** Ramka całego wiersza: komórki tabeli, karta albo węzeł. */
export function rowBox(hit: Hit): DOMRect {
  const { element, row } = hit;
  const cell = element.closest('[data-cell]');
  if (cell && row && attr(cell, 'data-row') === row) {
    const top = cell.getBoundingClientRect().top;
    const boxes = [...(cell.parentElement?.querySelectorAll(`[data-row="${row}"]`) ?? [])]
      .map((el) => el.getBoundingClientRect())
      .filter((b) => Math.abs(b.top - top) < 2);
    const left = Math.min(...boxes.map((b) => b.left));
    const right = Math.max(...boxes.map((b) => b.right));
    const box = cell.getBoundingClientRect();
    return new DOMRect(left, box.top, right - left, box.height);
  }
  const holder = cell ?? element.closest('[data-card]');
  if (holder && (cell || attr(holder, 'data-row') === row)) return holder.getBoundingClientRect();
  if (element instanceof SVGRectElement) return element.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const under = [...(element.parentElement?.querySelectorAll(':scope > rect') ?? [])]
    .map((el) => el.getBoundingClientRect())
    .find((b) => contains(b, box));
  return under ?? box;
}

const STOPS = '[data-cell], [data-edit], [data-field], [data-add]';

/** Elementy dostępne z klawiatury, w kolejności rysowania. */
export function stopsIn(svg: SVGSVGElement): SVGElement[] {
  return [...svg.querySelectorAll<SVGElement>(STOPS)].filter((el) => {
    if (el.hasAttribute('data-cell'))
      return (
        el.hasAttribute('data-field') || el.hasAttribute('data-row') || !!el.querySelector(EDIT)
      );
    return !el.parentElement?.closest('[data-cell]');
  });
}
