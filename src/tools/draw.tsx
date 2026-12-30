import { createContext, useContext, type ReactNode } from 'react';
import { blankLabel, fillBlanks, firstRow, marksIn, pathsIn, plain, rowPath } from './marks';
import type { Drawing } from './types';

/** `true` na ekranie edycji. Eksport renderuje ten sam rysunek bez elementów pomocniczych. */
export const EditMode = createContext(false);

/** Stała jasna paleta marki: eksport wygląda tak samo niezależnie od motywu strony. */
export const C = {
  brand: '#194770',
  brandDeep: '#10314f',
  sky: '#a6cbf0',
  ember: '#ffa962',
  emberInk: '#a34708',
  cream: '#ffeeb5',
  surface: '#faf6f3',
  raised: '#fffdfa',
  warm: '#fff6e3',
  cool: '#edf4fc',
  ink: '#2a2a2a',
  muted: '#5c5f66',
  line: '#c9d3de',
  danger: '#b3261e',
  dangerSoft: '#fbe4e2',
  success: '#1c6b45',
  successSoft: '#e2f2ea',
  white: '#ffffff',
} as const;

export const HEAD = "'Signika', system-ui, sans-serif";
export const BODY = "'Work Sans', system-ui, sans-serif";

let context: CanvasRenderingContext2D | null | undefined;

export function textWidth(value: string, size: number, weight = 400, family = BODY): number {
  const text = plain(value);
  if (context === undefined) {
    context =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  }
  if (!context) return text.length * size * 0.56;
  context.font = `${weight} ${size}px ${family}`;
  return context.measureText(text).width;
}

/**
 * Łamie tekst na linie mieszczące się w `width`; za długie słowa dzieli na części.
 * Znaczniki pól trafiają na początek pierwszej linii.
 */
export function wrap(value: string, width: number, size: number, weight = 400): string[] {
  const text = plain(value);
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      while (textWidth(word, size, weight) > width && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && textWidth(word.slice(0, cut), size, weight) > width) cut--;
        if (line) out.push(line);
        out.push(word.slice(0, cut));
        line = '';
        word = word.slice(cut);
      }
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, weight) > width) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  out[0] = marksIn(value) + (out[0] ?? '');
  return out;
}

export const lineHeight = (size: number) => Math.round(size * 1.4);
export const textHeight = (text: string, width: number, size: number, weight = 400) =>
  wrap(text, width, size, weight).length * lineHeight(size);

type TextProps = {
  x: number;
  y: number;
  text: string;
  width?: number;
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: 'start' | 'middle' | 'end';
  head?: boolean;
};

function shorten(text: string, width: number | undefined, size: number): string {
  if (!width || textWidth(text, size) <= width) return text;
  let end = text.length - 1;
  while (end > 3 && textWidth(`${text.slice(0, end)}…`, size) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Tekst z zawijaniem. `y` to górna krawędź pierwszej linii. */
export function Txt({
  x,
  y,
  text,
  width,
  size = 13,
  weight = 400,
  fill = C.ink,
  anchor = 'start',
  head = false,
}: Readonly<TextProps>) {
  const editing = useContext(EditMode);
  const paths = pathsIn(text);
  const hint = editing ? blankLabel(text) : undefined;
  const blank = hint !== undefined && !plain(text).replace(/^[•\s]+/, '');
  const shown = blank ? shorten(`+ ${hint}`, width, size) : hint ? fillBlanks(text) : text;
  const parts = width && !blank ? wrap(shown, width, size, weight) : shown.split('\n');
  return (
    <text
      data-edit={paths.join(' ') || undefined}
      data-blank={blank || undefined}
      fontFamily={head ? HEAD : BODY}
      fontSize={size}
      fontWeight={weight}
      fill={fill}
      textAnchor={anchor}
    >
      {parts.map((part, i) => (
        <tspan key={i} x={x} y={y + size + i * lineHeight(size)}>
          {plain(part)}
        </tspan>
      ))}
    </text>
  );
}

export function Box({
  x,
  y,
  w,
  h,
  fill = C.raised,
  stroke = C.line,
  sw = 1,
  r = 10,
}: Readonly<{
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  sw?: number;
  r?: number;
}>) {
  return (
    <rect
      x={x}
      y={y}
      width={Math.max(0, w)}
      height={Math.max(0, h)}
      rx={r}
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
    />
  );
}

/** Strzałka rysowana jako linia i grot (bez `marker`, żeby eksport nie zależał od identyfikatorów). */
export function Arrow({
  d,
  tip,
  angle = 0,
  color = C.brand,
  width = 1.8,
  dashed = false,
}: Readonly<{
  d: string;
  tip: [number, number];
  angle?: number;
  color?: string;
  width?: number;
  dashed?: boolean;
}>) {
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      <path
        d="M0,0 L-10,-5 L-10,5 z"
        fill={color}
        transform={`translate(${tip[0]} ${tip[1]}) rotate(${angle})`}
      />
    </g>
  );
}

export type Card = {
  title: string;
  body?: string[];
  accent?: string;
  fill?: string;
  /** Pasek postępu 0–1. */
  bar?: number;
  /** Grupa, do której można przeciągnąć albo dodać wiersz: `zbiór.pole?kolumna=wartość`. */
  group?: string;
};

/** Przycisk „+” dodający wiersz od razu w tej grupie. Nie trafia do eksportu. */
function AddHere({ group, x, y }: Readonly<{ group: string; x: number; y: number }>) {
  if (!useContext(EditMode)) return null;
  return (
    <g data-add={group}>
      <circle cx={x} cy={y} r={13} fill={C.white} stroke={C.brand} strokeWidth={1.5} />
      <path d={`M${x - 5},${y} h10 M${x},${y - 5} v10`} stroke={C.brand} strokeWidth={2} />
    </g>
  );
}

/** Obszar upuszczania przeciąganych kart. Nie trafia do eksportu. */
export function DropZone(props: Readonly<{ group: string; x: number; w: number; h: number }>) {
  if (!useContext(EditMode)) return null;
  return (
    <rect
      data-group={props.group}
      x={props.x}
      y={0}
      width={props.w}
      height={props.h}
      fill={C.white}
      fillOpacity={0}
    />
  );
}

const PAD = 14;

export function cardHeight(card: Card, width: number): number {
  const inner = width - PAD * 2;
  let h = PAD + textHeight(card.title, inner, 15, 600) + PAD;
  for (const item of card.body ?? []) h += textHeight(item, inner, 13) + 4;
  if (card.body?.length) h += 6;
  if (card.bar !== undefined) h += 16;
  return h;
}

export function CardBox({
  x,
  y,
  w,
  h,
  card,
}: Readonly<{ x: number; y: number; w: number; h?: number; card: Card }>) {
  const inner = w - PAD * 2;
  const height = h ?? cardHeight(card, w);
  const items = card.body ?? [];
  const offsets = items.reduce<number[]>(
    (acc, item) => [...acc, (acc.at(-1) ?? 0) + textHeight(item, inner, 13) + 4],
    [0],
  );
  const rowPaths = new Set(pathsIn([card.title, ...items].join('\n')).map(rowPath));
  const bodyTop = y + PAD + textHeight(card.title, inner, 15, 600) + 6;
  const bodyEnd = bodyTop + (offsets.at(-1) ?? 0);
  const body = items.map((item, i) => (
    <Txt key={i} x={x + PAD} y={bodyTop + (offsets[i] ?? 0)} text={item} width={inner} />
  ));
  return (
    <g
      data-card=""
      data-row={rowPaths.size === 1 ? [...rowPaths][0] : undefined}
      data-group={card.group}
    >
      <Box x={x} y={y} w={w} h={height} fill={card.fill ?? C.raised} />
      <rect x={x + PAD} y={y} width={36} height={4} rx={2} fill={card.accent ?? C.ember} />
      <Txt
        x={x + PAD}
        y={y + PAD}
        text={card.title}
        width={inner}
        size={15}
        weight={600}
        fill={C.brandDeep}
        head
      />
      {body}
      {card.bar !== undefined && (
        <g>
          <Box x={x + PAD} y={bodyEnd + 4} w={inner} h={8} r={4} fill={C.cool} stroke="none" />
          {card.bar > 0 && (
            <Box
              x={x + PAD}
              y={bodyEnd + 4}
              w={inner * card.bar}
              h={8}
              r={4}
              fill={C.brand}
              stroke="none"
            />
          )}
        </g>
      )}
      {card.group && <AddHere group={card.group} x={x + w - 22} y={y + 22} />}
    </g>
  );
}

/** Siatka kart; każdy rząd ma wysokość najwyższej karty. */
export function grid(cards: Card[], columns: number, width: number, gap = 14, top = 0) {
  const w = (width - gap * (columns - 1)) / columns;
  const nodes: ReactNode[] = [];
  let y = top;
  for (let i = 0; i < cards.length; i += columns) {
    const row = cards.slice(i, i + columns);
    const h = Math.max(...row.map((c) => cardHeight(c, w)));
    row.forEach((card, j) =>
      nodes.push(<CardBox key={`${i}-${j}`} x={j * (w + gap)} y={y} w={w} h={h} card={card} />),
    );
    y += h + gap;
  }
  return { nodes, bottom: cards.length ? y - gap : top };
}

/** `edit`: ścieżka pola wyboru albo liczby, której komórka nie pokazuje jako tekstu użytkownika. */
export type Cell =
  string | { text: string; fill?: string; bold?: boolean; color?: string; edit?: string };

/** Tabela z automatyczną wysokością wierszy. Szerokości kolumn w pikselach. */
export function table(widths: number[], head: string[], body: Cell[][], top = 0) {
  const pad = 8;
  const nodes: ReactNode[] = [];
  let y = top;
  [
    head.map((t): Cell => ({ text: t, fill: C.brand, bold: true, color: C.white })),
    ...body,
  ].forEach((row, i) => {
    const items = row.map((c): Exclude<Cell, string> => (typeof c === 'string' ? { text: c } : c));
    const owner = i
      ? (firstRow(items.map((c) => c.text)) ??
        items.map((c) => rowPath(c.edit ?? '')).find(Boolean))
      : undefined;
    const h = Math.max(
      30,
      ...items.map(
        (c, j) =>
          textHeight(c.text, (widths[j] ?? 100) - pad * 2, 12.5, c.bold ? 600 : 400) + pad * 2,
      ),
    );
    let x = 0;
    items.forEach((c, j) => {
      const w = widths[j] ?? 100;
      nodes.push(
        <g
          key={`${i}-${j}`}
          data-cell=""
          data-row={owner}
          data-field={c.edit}
          data-head={i ? plain(head[j] ?? '') : undefined}
          data-column={i ? pathsIn(head[j] ?? '')[0] : undefined}
        >
          <Box x={x} y={y} w={w} h={h} r={0} fill={c.fill ?? (i % 2 ? C.raised : C.surface)} />
          <Txt
            x={x + pad}
            y={y + pad}
            text={c.text}
            width={w - pad * 2}
            size={12.5}
            weight={c.bold ? 600 : 400}
            fill={c.color}
          />
        </g>,
      );
      x += w;
    });
    y += h;
  });
  return { nodes, bottom: y, width: widths.reduce((a, b) => a + b, 0) };
}

export function empty(message = 'Brak danych. Użyj przycisku „Dodaj” pod schematem.'): Drawing {
  return {
    width: 640,
    height: 80,
    content: <Txt x={320} y={28} text={message} anchor="middle" fill={C.muted} size={14} />,
  };
}

const MARGIN = 28;

/** Ramka eksportu: tło, nagłówek z nazwą narzędzia i projektu, podpis. */
export function frame(drawing: Drawing, title: string, subtitle: string, plain = false): Drawing {
  if (plain) return page(drawing);
  const width = Math.max(720, drawing.width + MARGIN * 2);
  const inner = width - MARGIN * 2;
  const titleH = textHeight(title, inner, 24, 700);
  const subH = subtitle ? textHeight(subtitle, inner, 14) + 4 : 0;
  const top = MARGIN + titleH + subH + 14;
  const height = top + drawing.height + 46;
  return {
    width,
    height,
    content: (
      <>
        <rect width={width} height={height} fill={C.surface} />
        <rect width={width} height={6} fill={C.brand} />
        <Txt
          x={MARGIN}
          y={MARGIN - 8}
          text={title}
          width={inner}
          size={24}
          weight={700}
          fill={C.brand}
          head
        />
        {subtitle && (
          <Txt
            x={MARGIN}
            y={MARGIN - 8 + titleH + 2}
            text={subtitle}
            width={inner}
            size={14}
            fill={C.muted}
          />
        )}
        <g transform={`translate(${(width - drawing.width) / 2} ${top})`}>{drawing.content}</g>
        <Txt
          x={width - MARGIN}
          y={height - 30}
          text="zaplon.org.pl/narzedzia"
          anchor="end"
          size={11}
          fill={C.muted}
        />
      </>
    ),
  };
}

/** Biała kartka z marginesami dla pism wychodzących od użytkownika. */
function page(drawing: Drawing): Drawing {
  const margin = 60;
  const width = drawing.width + margin * 2;
  const height = drawing.height + margin * 2;
  return {
    width,
    height,
    content: (
      <>
        <rect width={width} height={height} fill={C.white} />
        <g transform={`translate(${margin} ${margin})`}>{drawing.content}</g>
      </>
    ),
  };
}
