import { buildPdf, pageBreaks, pageLayout, type PdfPage } from './pdf';

const FONTS = [
  ['Signika', '/fonts/Signika.woff2'],
  ['Work Sans', '/fonts/WorkSans.woff2'],
] as const;

/** Limit płótna bezpieczny także dla przeglądarek mobilnych. */
const MAX_PIXELS = 16_000_000;

let fontCss: Promise<string> | undefined;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result as string));
    reader.addEventListener('error', () => reject(new Error('Nie udało się odczytać czcionki.')));
    reader.readAsDataURL(blob);
  });

/** Czcionki wbudowane w plik, żeby SVG i PNG wyglądały tak samo poza stroną. */
function embeddedFonts(): Promise<string> {
  fontCss ??= Promise.all(
    FONTS.map(async ([family, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error('font');
      const data = await toDataUrl(await response.blob());
      return `@font-face{font-family:'${family}';src:url(${data}) format('woff2');font-weight:300 700;}`;
    }),
  )
    .then((rules) => rules.join(''))
    .catch(() => {
      fontCss = undefined; // Bez czcionek eksport nadal działa (czcionka systemowa).
      return '';
    });
  return fontCss;
}

async function serialize(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const [, , width = 0, height = 0] = (copy.getAttribute('viewBox') ?? '').split(' ').map(Number);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  for (const name of ['class', 'style']) copy.removeAttribute(name);
  for (const node of copy.querySelectorAll('*')) {
    for (const name of node.getAttributeNames())
      if (name.startsWith('data-')) node.removeAttribute(name);
  }
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await embeddedFonts();
  copy.prepend(style);
  return { markup: new XMLSerializer().serializeToString(copy), width, height };
}

export function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const svgBlob = (markup: string) => new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });

export async function exportSvg(svg: SVGSVGElement, name: string): Promise<void> {
  const { markup } = await serialize(svg);
  download(`${name}.svg`, svgBlob(markup));
}

async function rasterize(markup: string, width: number, height: number) {
  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (width * height)));
  const url = URL.createObjectURL(svgBlob(markup));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Przeglądarka nie obsługuje rysowania.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, context, scale };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPng(svg: SVGSVGElement, name: string): Promise<void> {
  const { markup, width, height } = await serialize(svg);
  const { canvas } = await rasterize(markup, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Nie udało się utworzyć obrazu PNG.');
  download(`${name}.png`, blob);
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('Ta przeglądarka nie obsługuje eksportu PDF. Zaktualizuj ją lub pobierz PNG.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Pisma (`letter`) mają boczne marginesy w rysunku; dokładamy tylko górny i dolny. */
export async function exportPdf(
  svg: SVGSVGElement,
  name: string,
  title: string,
  letter = false,
): Promise<void> {
  const { markup, width, height } = await serialize(svg);
  const { canvas, context, scale } = await rasterize(markup, width, height);
  const layout = pageLayout(width, height, letter ? 0 : 24, letter ? 30 : 24);
  const rowsEqual = (y: number) => {
    const { data } = context.getImageData(0, y - 1, canvas.width, 2);
    const line = canvas.width * 4;
    for (let i = 0; i < line; i++) if (data[i] !== data[i + line]) return false;
    return true;
  };
  const breaks = pageBreaks(canvas.height, Math.floor(layout.sliceHeight * scale), rowsEqual);
  const pages: PdfPage[] = [];
  let top = 0;
  for (const bottom of [...breaks, canvas.height]) {
    const { data } = context.getImageData(0, top, canvas.width, bottom - top);
    const rgb = new Uint8Array((data.length / 4) * 3);
    for (let i = 0, j = 0; i < data.length; i += 4) {
      rgb[j++] = data[i] as number;
      rgb[j++] = data[i + 1] as number;
      rgb[j++] = data[i + 2] as number;
    }
    pages.push({ data: await deflate(rgb), width: canvas.width, height: bottom - top });
    top = bottom;
  }
  download(`${name}.pdf`, buildPdf(pages, layout, scale, title));
}
