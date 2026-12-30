import { charCount, daysBetween } from './defs/grant';
import { LIMITS, textStats } from './defs/social';
import { buildPdf, pageBreaks, pageLayout } from './pdf';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  computeCba,
  computeCpm,
  contributionGap,
  computeEvm,
  computePert,
  normalCdf,
  progress,
} from './calc';
import { toCsv } from './csv';
import { frame } from './draw';
import { TOOLS } from './registry';
import { cleanSlice, emptySlice } from './schema';
import { SLICES } from './slices';
import { fromJson, readProject, toJson } from './storage';
import type { Slice, Store } from './types';
import { rows } from './values';
import { WORKFLOWS } from './workflows';

const storeFor = (names: string[], source: 'example' | 'empty'): Store =>
  Object.fromEntries(
    [...names, 'meta'].map((name) => {
      const definition = SLICES[name] as Slice;
      return [
        name,
        source === 'empty' ? emptySlice(definition) : cleanSlice(definition, definition.example),
      ];
    }),
  );

describe('rejestr narzędzi', () => {
  it('ma 63 narzędzia o unikalnych identyfikatorach i istniejących zbiorach danych', () => {
    expect(TOOLS).toHaveLength(63);
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(63);
    for (const tool of TOOLS) for (const name of tool.slices) expect(SLICES[name]).toBeDefined();
  });

  it.each(TOOLS.map((t) => [t.id, t] as const))(
    '%s rysuje przykład i puste dane bez NaN',
    (_, tool) => {
      for (const source of ['example', 'empty'] as const) {
        const store = storeFor(tool.slices, source);
        const drawing = frame(tool.draw(store), tool.name, 'Projekt');
        const svg = renderToStaticMarkup(
          createElement('svg', null, createElement(Fragment, null, drawing.content)),
        );
        expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/);
        expect(drawing.width).toBeGreaterThan(0);
        expect(drawing.height).toBeGreaterThan(0);
        tool.check?.(store);
      }
    },
  );

  it.each(TOOLS.map((t) => [t.id, t] as const))(
    '%s: eksport i import JSON zachowują dane',
    (_, tool) => {
      const store = storeFor(tool.slices, 'example');
      const back = fromJson(toJson(tool.id, store), [...tool.slices, 'meta']);
      expect(back).toEqual(store);
    },
  );
});

describe('import JSON', () => {
  it('odrzuca obce i uszkodzone pliki', () => {
    expect(() => fromJson('{', ['swot'])).toThrow('JSON');
    expect(() => fromJson('{"app":"inne"}', ['swot'])).toThrow('Zapłon');
    expect(() => fromJson(toJson('swot', storeFor(['swot'], 'example')), ['okr'])).toThrow(
      'innego',
    );
  });

  it('usuwa nieznane klucze, złe typy i próby zanieczyszczenia prototypu', () => {
    const text = `{"app":"zaplon-narzedzia","version":1,"data":{"raci":{"evil":1,
      "roles":[{"id":"__proto__","name":5}],
      "tasks":[{"id":"z1","name":"x","marks":{"__proto__":"A","r1":"Q","r2":"R"}}]}}}`;
    const raci = fromJson(text, ['raci']).raci ?? {};
    expect(raci).not.toHaveProperty('evil');
    expect(rows(raci.roles)[0]?.id).not.toBe('__proto__');
    expect(rows(raci.roles)[0]?.name).toBe('');
    expect(rows(raci.tasks)[0]?.marks).toEqual({ r2: 'R' });
  });
});

describe('obliczenia', () => {
  const task = (id: string, duration: number, preds: string[] = []) => ({
    id,
    code: id,
    duration,
    preds,
  });

  it('CPM: ścieżka krytyczna i zapas', () => {
    const { tasks, end, cycle } = computeCpm([
      task('a', 2),
      task('b', 3, ['a']),
      task('c', 1, ['a']),
      task('d', 2, ['b', 'c']),
    ]);
    const by = Object.fromEntries(tasks.map((t) => [t.code, t]));
    expect(end).toBe(7);
    expect(cycle).toEqual([]);
    expect(by.c).toMatchObject({ es: 2, ef: 3, ls: 4, lf: 5, slack: 2, critical: false });
    expect(tasks.filter((t) => t.critical).map((t) => t.code)).toEqual(['a', 'b', 'd']);
  });

  it('CPM: wykrywa cykl i planuje pozostałe zadania', () => {
    const r = computeCpm([task('a', 1), task('b', 1, ['c']), task('c', 1, ['b'])]);
    expect(r.cycle).toEqual(['b', 'c']);
    expect(r.end).toBe(1);
  });

  it('EVM', () => {
    const r = computeEvm(1000, 500, 400, 500);
    expect(r).toMatchObject({ cv: -100, sv: -100, cpi: 0.8, spi: 0.8, eac: 1250, vac: -250 });
    expect(computeEvm(1000, 0, 0, 0).cpi).toBeNaN();
  });

  it('CBA: NPV, BCR i okres zwrotu', () => {
    const r = computeCba(
      [
        { id: '1', kind: 'cost', year: 0, amount: 100 },
        { id: '2', kind: 'benefit', year: 1, amount: 60 },
        { id: '3', kind: 'benefit', year: 2, amount: 60 },
      ],
      0,
    );
    expect(r).toMatchObject({ npv: 20, bcr: 1.2, payback: 2 });
  });

  it('postęp działa dla wskaźników rosnących i malejących', () => {
    expect(progress(0, 10, 5)).toBe(0.5);
    expect(progress(10, 0, 2)).toBe(0.8);
    expect(progress(0, 10, 20)).toBe(1);
  });
});

describe('PERT', () => {
  const task = (id: string, duration: number, opt: number, pes: number, preds: string[] = []) => ({
    id,
    code: id,
    duration,
    opt,
    pes,
    preds,
  });

  it('liczy czas oczekiwany, odchylenie ścieżki i prawdopodobieństwo', () => {
    const r = computePert([task('a', 4, 2, 12), task('b', 3, 0, 0, ['a'])], 8);
    expect(r.end).toBe(8);
    expect(r.sd).toBeCloseTo(10 / 6, 6);
    expect(r.probability).toBeCloseTo(0.5, 3);
  });

  it('dystrybuanta rozkładu normalnego', () => {
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
  });
});

describe('CSV', () => {
  it('używa średnika, przecinka dziesiętnego i cytuje znaki specjalne', () => {
    expect(toCsv([['a;b', 'c"d', 1.5, -2]])).toBe('\uFEFF"a;b";"c""d";1,5;-2\r\n');
  });

  it('neutralizuje formuły w tekstach', () => {
    expect(toCsv([['=1+1', '@x', '-y']])).toBe("\uFEFF'=1+1;'@x;'-y\r\n");
  });

  it.each(TOOLS.filter((t) => t.csv).map((t) => [t.id, t] as const))(
    '%s: każdy wiersz ma tyle pól co nagłówek',
    (_, tool) => {
      const [head, ...body] = tool.csv?.(storeFor(tool.slices, 'example')) ?? [];
      expect(body.length).toBeGreaterThan(0);
      for (const row of body) expect(row).toHaveLength(head?.length ?? 0);
    },
  );
});

describe('ścieżki i plik projektu', () => {
  it('każdy krok wskazuje istniejące narzędzie, bez powtórzeń w ścieżce', () => {
    const ids = new Set(TOOLS.map((t) => t.id));
    for (const path of WORKFLOWS) {
      const steps = path.steps.map((s) => s.tool);
      expect(steps.filter((s) => !ids.has(s))).toEqual([]);
      expect(new Set(steps).size).toBe(steps.length);
    }
  });

  it('plik z wszystkimi zbiorami wczytuje się bez strat', () => {
    const store = storeFor(Object.keys(SLICES), 'example');
    expect(readProject(toJson('project', store))).toEqual(store);
  });
});

describe('wkład własny', () => {
  it('rozróżnia przesunięcie z dotacji od dodania nowych kosztów', () => {
    const { shift, add } = contributionGap(2720, 20280, 15, 'total');
    expect(shift).toBeCloseTo(322, 6);
    expect(add).toBeCloseTo(322 / 0.85, 6);
    expect((2720 + (add ?? 0)) / (20280 + (add ?? 0))).toBeCloseTo(0.15, 9);
  });

  it('procent liczony od dotacji', () => {
    const { shift, add } = contributionGap(1000, 10000, 20, 'grant');
    expect(add).toBe(1000);
    expect((1000 + (shift ?? 0)) / (10000 - (shift ?? 0))).toBeCloseTo(0.2, 9);
  });
});

describe('eksport PDF', () => {
  it('dobiera orientację i format strony', () => {
    expect(pageLayout(700, 900, 24).page).toEqual([595.28, 841.89]);
    expect(pageLayout(900, 500, 24).page).toEqual([841.89, 595.28]);
    expect(pageLayout(2000, 600, 24).page).toEqual([1190.55, 841.89]);
  });
  it('tnie strony w odstępie, a gdy go brak, na granicy strony', () => {
    expect(pageBreaks(250, 100, (y) => y >= 80 && y <= 85)).toEqual([84, 184]);
    expect(pageBreaks(250, 100, () => false)).toEqual([100, 200]);
    expect(pageBreaks(100, 100, () => false)).toEqual([]);
  });
  it('tworzy plik z poprawnymi przesunięciami obiektów', async () => {
    const page = { data: new Uint8Array([1, 2, 3]), width: 10, height: 10 };
    const blob = buildPdf([page, page], pageLayout(10, 10, 0), 2, 'Żółć');
    const text = new TextDecoder('latin1').decode(await blob.arrayBuffer());
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) =>
      expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true),
    );
    expect(text).toContain('/Count 2');
  });
});

describe('wniosek o grant', () => {
  it('liczy dni między datami', () => {
    expect(daysBetween('2027-02-15', '2027-05-01')).toBe(75);
    expect(daysBetween('', '2027-05-01')).toBeNull();
  });
  it('liczy znaki Unicode, nie jednostki UTF-16', () => {
    expect(charCount('żółć 😀')).toBe(6);
  });
});

describe('media społecznościowe', () => {
  it('liczy znaki Unicode, hashtagi i oznaczenia', () => {
    expect(textStats('żółć 😀 #wolontariat #Zapłon @fundacja a#nie')).toEqual({
      chars: 43,
      hashtags: 2,
      mentions: 1,
    });
  });

  it('zna limity trzech platform', () => {
    expect(LIMITS.instagram).toMatchObject({ max: 2200, hashtags: 30, mentions: 20 });
    expect(LIMITS.linkedin?.max).toBe(3000);
    expect(LIMITS.facebook?.max).toBe(63206);
  });

  it('ostrzega o rolce bez hooka na początku i o nadmiarze znaków', () => {
    const reel = TOOLS.find((t) => t.id === 'skrypt-rolki');
    const store = storeFor(['reelscript'], 'example');
    expect(reel?.check?.(store)).toEqual([]);
    store.reelscript = {
      ...store.reelscript,
      scenes: [{ id: 'a', part: 'value', sec: 200, spoken: 'x', onscreen: '', visual: '' }],
    };
    const warnings = reel?.check?.(store) ?? [];
    expect(warnings.join(' ')).toContain('hookiem');
    expect(warnings.join(' ')).toContain('3 minuty');
  });
});

describe('efekty dźwiękowe', () => {
  const plan = TOOLS.find((t) => t.id === 'plan-dzwieku');
  const example = () => storeFor(['sfxplan', 'sfxlicenses'], 'example');

  it('przykład nie ma ostrzeżeń', () => {
    expect(plan?.check?.(example())).toEqual([]);
  });

  it('ostrzega o riserze bez puenty 2 s później', () => {
    const store = example();
    const original = (store.sfxplan?.cues ?? []) as { id: string; event: string; at: number }[];
    const cues = original.map((c) => (c.event === 'punchline' ? { ...c, at: 30 } : c));
    store.sfxplan = { ...store.sfxplan, cues };
    expect((plan?.check?.(store) ?? []).join(' ')).toContain('Riser');
  });

  it('ostrzega o efekcie w trakcie ciszy i o pliku bez wpisu licencji', () => {
    const store = example();
    store.sfxplan = {
      ...store.sfxplan,
      cues: [
        { id: 'a', at: 10, event: 'silence', file: '', note: '' },
        { id: 'b', at: 10.2, event: 'title', file: 'nowy.wav', note: '' },
      ],
    };
    const text = (plan?.check?.(store) ?? []).join(' ');
    expect(text).toContain('Cisza');
    expect(text).toContain('nowy.wav');
  });

  it('wymaga atrybucji przy CC BY i odradza CC BY-NC', () => {
    const store = example();
    store.sfxlicenses = {
      files: [
        {
          id: 'a',
          name: 'a.wav',
          source: 'freesound',
          license: 'ccby',
          url: 'x',
          date: '2027-04-06',
          credit: '',
        },
        {
          id: 'b',
          name: 'b.wav',
          source: 'freesound',
          license: 'ccbync',
          url: 'x',
          date: '2027-04-06',
          credit: '',
        },
      ],
    };
    const text = (plan?.check?.(store) ?? []).join(' ');
    expect(text).toContain('atrybucji');
    expect(text).toContain('CC BY-NC');
  });
});
