import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EditMode, frame } from './draw';
import {
  addRow,
  dropRow,
  duplicateRow,
  markStore,
  removeRow,
  resolve,
  setValue,
  shiftRow,
} from './edit';
import { mark, pathsIn, plain } from './marks';
import { TOOLS } from './registry';
import { cleanSlice, emptySlice } from './schema';
import { SLICES } from './slices';
import type { Slice, Store, Tool } from './types';
import { rows } from './values';

const storeFor = (tool: Tool, source: 'example' | 'empty'): Store =>
  Object.fromEntries(
    [...tool.slices, 'meta'].map((name) => {
      const def = SLICES[name] as Slice;
      return [name, source === 'empty' ? emptySlice(def) : cleanSlice(def, def.example)];
    }),
  );

const render = (tool: Tool, store: Store, edit: boolean) =>
  renderToStaticMarkup(
    createElement(
      EditMode,
      { value: edit },
      createElement('svg', null, frame(tool.draw(store), tool.name, 'P').content),
    ),
  );

const texts = (svg: string) =>
  [...svg.matchAll(/<text([^>]*)>(.*?)<\/text>/g)]
    .filter(([, attrs = '']) => !attrs.includes('data-blank'))
    .map(([, , body = '']) => body.replace(/<[^>]+>/g, ' ').trim())
    .filter(Boolean);

const cases = TOOLS.map((t) => [t.id, t] as const);

describe('znaczniki pól', () => {
  it('nie zmieniają treści i wskazują pole każdej linii', () => {
    const marked = mark('jeden\ndwa', 'a.b', 'Etykieta');
    expect(plain(marked)).toBe('jeden\ndwa');
    expect(marked.split('\n').map(pathsIn)).toEqual([['a.b'], ['a.b']]);
  });

  it.each(cases)('%s: ekran edycji pokazuje tę samą treść co eksport', (_, tool) => {
    const store = storeFor(tool, 'example');
    const clean = texts(render(tool, store, false));
    const edited = texts(render(tool, markStore(store), true));
    for (const text of clean)
      if (!/^(brak|do uzupełnienia|……)$/.test(text)) expect(edited).toContain(text);
  });

  it('puste pole w środku zdania ma widoczną nazwę tylko na ekranie edycji', () => {
    const tool = TOOLS.find((t) => t.id === 'su-wniosek') as Tool;
    const store = storeFor(tool, 'empty');
    expect(render(tool, markStore(store), true)).toContain('w sprawie [W sprawie]');
    expect(render(tool, store, false)).toContain('w sprawie ……');
  });

  it.each(cases)('%s: eksport nie zawiera znaczników ani elementów pomocniczych', (_, tool) => {
    const svg = render(tool, storeFor(tool, 'example'), false);
    expect(plain(svg)).toBe(svg);
    expect(svg).not.toMatch(/data-add|data-blank|data-edit/);
  });

  it.each(cases)('%s: każda ścieżka na schemacie wskazuje istniejące pole', (_, tool) => {
    for (const source of ['example', 'empty'] as const) {
      const store = storeFor(tool, source);
      const svg = render(tool, markStore(store), true);
      expect(plain(svg)).toBe(svg);
      const paths = [...svg.matchAll(/data-(?:edit|field|row|column)="([^"]*)"/g)]
        .flatMap(([, value = '']) => value.split(' '))
        .filter(Boolean);
      for (const path of paths) expect(resolve(store, path), path).toBeDefined();
    }
  });
});

const ids = (store: { data: Record<string, unknown> } | null, key = 'cards') =>
  rows(store?.data[key] as never).map((r) => r.id);
const board: Store = {
  kanban: {
    wipDoing: 0,
    wipReview: 0,
    cards: [
      { id: 'a', name: 'A', column: 'todo', owner: '', due: '' },
      { id: 'b', name: 'B', column: 'doing', owner: '', due: '' },
      { id: 'c', name: 'C', column: 'todo', owner: '', due: '' },
    ],
  },
};
const groups = ['column'];

describe('operacje na wierszach', () => {
  it('zmienia wartość komórki i pola', () => {
    const { data } = setValue(board, 'kanban.cards.b.name', 'X');
    expect(rows(data.cards)[1]?.name).toBe('X');
    expect(setValue(board, 'kanban.wipDoing', 3).data.wipDoing).toBe(3);
  });

  it('dodaje, powiela i usuwa', () => {
    const added = addRow(board, 'kanban.cards', { column: 'review' }, 'a');
    expect(rows(added.data.cards)[1]).toMatchObject({ column: 'review', name: '' });
    expect(ids(duplicateRow(board, 'kanban.cards.a'))).toHaveLength(4);
    expect(ids(removeRow(board, 'kanban.cards.a'))).toEqual(['b', 'c']);
  });

  it('przesuwa w obrębie grupy', () => {
    expect(ids(shiftRow(board, 'kanban.cards.c', -1, groups))).toEqual(['c', 'b', 'a']);
    expect(shiftRow(board, 'kanban.cards.b', 1, groups)).toBeNull();
  });

  it('upuszczenie zmienia kolejność i kolumnę', () => {
    const moved = dropRow(
      board,
      'kanban.cards.a',
      { kind: 'row', path: 'kanban.cards.b', after: true },
      groups,
    );
    expect(ids(moved)).toEqual(['b', 'a', 'c']);
    expect(rows(moved?.data.cards)[1]?.column).toBe('doing');
    const grouped = dropRow(board, 'kanban.cards.a', { kind: 'group', values: { column: 'done' } });
    expect(rows(grouped?.data.cards).at(-1)).toMatchObject({ id: 'a', column: 'done' });
  });

  it('nie pozwala podpiąć elementu drzewa pod własną gałąź', () => {
    const tree: Store = {
      goalTree: {
        core: '',
        above: [],
        below: [
          { id: 'x', name: '', parent: '' },
          { id: 'y', name: '', parent: 'x' },
        ],
      },
    };
    const drop = (from: string, to: string) =>
      dropRow(tree, `goalTree.below.${from}`, {
        kind: 'row',
        path: `goalTree.below.${to}`,
        after: true,
      });
    expect(drop('x', 'y')).toBeNull();
    expect(drop('y', 'x')).toBeNull();
  });
});
