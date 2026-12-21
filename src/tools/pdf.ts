/** Minimalny zapis PDF: strony z obrazem o bezstratnej kompresji, bez bibliotek. */

const A4 = [595.28, 841.89] as const;
const A3 = [841.89, 1190.55] as const;
/** 1 px rysunku przy 96 dpi. Rysunków nie powiększamy ponad naturalny rozmiar. */
const NATURAL = 0.75;
/** Poniżej tej skali tekst 13 px schodzi pod ok. 6,5 pkt, więc bierzemy A3. */
const SMALL = 0.5;

export interface Layout {
  page: [number, number];
  /** Górny i dolny margines każdej strony, w punktach. */
  marginY: number;
  /** Punkty PDF na jeden piksel rysunku. */
  ratio: number;
  /** Wysokość rysunku mieszcząca się na jednej stronie, w pikselach rysunku. */
  sliceHeight: number;
}

export function pageLayout(
  width: number,
  height: number,
  marginX: number,
  marginY = marginX,
): Layout {
  const landscape = width > height * 1.15;
  const fit = (size: readonly [number, number]) => {
    const page: [number, number] = landscape ? [size[1], size[0]] : [size[0], size[1]];
    const inner = [page[0] - marginX * 2, page[1] - marginY * 2] as const;
    return { page, inner, ratio: Math.min(NATURAL, inner[0] / width) };
  };
  let chosen = fit(A4);
  if (chosen.ratio < SMALL) chosen = fit(A3);
  let { ratio } = chosen;
  // Niewielki nadmiar zmniejszamy, żeby nie powstała prawie pusta druga strona.
  const onePage = chosen.inner[1] / height;
  if (onePage < ratio && onePage >= ratio * 0.85) ratio = onePage;
  return { page: chosen.page, marginY, ratio, sliceHeight: chosen.inner[1] / ratio };
}

/**
 * Wiersze pikseli, przed którymi zaczynają się kolejne strony. Cięcie wypada tam,
 * gdzie cztery sąsiednie wiersze są identyczne (odstęp), a nie w środku liter.
 */
export function pageBreaks(
  height: number,
  pageHeight: number,
  sameAsPrevious: (y: number) => boolean,
): number[] {
  const breaks: number[] = [];
  let start = 0;
  while (height - start > pageHeight) {
    const limit = start + pageHeight;
    let cut = limit;
    for (let y = limit; y > start + pageHeight * 0.6; y--) {
      if (sameAsPrevious(y) && sameAsPrevious(y - 1) && sameAsPrevious(y - 2)) {
        cut = y - 1;
        break;
      }
    }
    breaks.push(cut);
    start = cut;
  }
  return breaks;
}

export interface PdfPage {
  /** Obraz RGB skompresowany zlib (FlateDecode). */
  data: Uint8Array;
  width: number;
  height: number;
}

const hexTitle = (title: string) =>
  `<FEFF${[...title]
    .flatMap((c) => Array.from({ length: c.length }, (_, i) => c.charCodeAt(i)))
    .map((code) => code.toString(16).padStart(4, '0'))
    .join('')}>`;

export function buildPdf(pages: PdfPage[], layout: Layout, scale: number, title: string): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, dictionary: string, stream?: Uint8Array) => {
    offsets[id] = length;
    push(`${id} 0 obj\n${dictionary}\n`);
    if (stream) {
      push('stream\n');
      push(stream);
      push('\nendstream\n');
    }
    push('endobj\n');
  };

  const [pageWidth, pageHeight] = layout.page;
  // Obiekty: 1 katalog, 2 drzewo stron, 3 metadane, potem po 3 na stronę.
  const ids = pages.map((_, i) => 4 + i * 3);
  push('%PDF-1.5\n');
  push(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Count ${pages.length} /Kids [${ids.map((id) => `${id} 0 R`).join(' ')}] >>`,
  );
  object(3, `<< /Title ${hexTitle(title)} >>`);
  pages.forEach((page, i) => {
    const id = ids[i] as number;
    const width = (page.width / scale) * layout.ratio;
    const height = (page.height / scale) * layout.ratio;
    const x = (pageWidth - width) / 2;
    const y = pageHeight - layout.marginY - height;
    const content = encoder.encode(
      `q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im Do Q`,
    );
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
        `/Resources << /XObject << /Im ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${page.data.length} >>`,
      page.data,
    );
  });

  const start = length;
  const size = offsets.length;
  push(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
