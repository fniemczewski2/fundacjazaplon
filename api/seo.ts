import type { ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { SITEMAP_PATHS, siteUrl } from './_lib/config.js';
import { supabaseEnv } from './_lib/auth.js';
import { escapeHtml } from './_lib/graph.js';
import type { ApiRequest } from './_lib/http.js';

const CACHE_SECONDS = 3600;
const SITE_TITLE_SUFFIX = 'Fundacja „Zapłon”';
const MAX_SLUG_LENGTH = 200;
const TEMPLATE_TIMEOUT_MS = 4000;
const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

type PostRow = { slug: string; updated_at: string | null; published_at: string | null };

const urlEntry = (loc: string, lastmod?: string | null) =>
  `  <url>\n    <loc>${escapeHtml(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}\n  </url>`;

/**
 * Jedna funkcja obsługuje dwie rzeczy (limit 12 funkcji na planie Hobby):
 * - `/sitemap.xml` - mapa strony z wpisami z bazy,
 * - `/api/seo?post=<slug>` - HTML wpisu z meta tagami dla robotów (podgląd linków, indeksowanie).
 *   Do tej funkcji kieruje wyłącznie reguła w vercel.json dla user-agentów robotów; ludzie dostają statyczny index.html.
 */
export default async function handler(req: ApiRequest, res: ServerResponse) {
  const slug = new URL(req.url ?? '/', siteUrl()).searchParams.get('post');
  if (slug === null) return sitemap(res);
  return postPage(slug, res);
}

const db = () => {
  const env = supabaseEnv();
  return env
    ? createClient(env.url, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
};

type PostMeta = { title: string; excerpt: string | null; cover_url: string | null };

async function loadPostMeta(slug: string): Promise<PostMeta | null | 'error'> {
  const client = db();
  if (!client) return 'error';
  const { data, error } = await client
    .from('posts')
    .select('title, excerpt, cover_url')
    .eq('slug', slug)
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (error) {
    console.error('seo post:', error.message);
    return 'error';
  }
  return (data as PostMeta | null) ?? null;
}

async function loadTemplate(): Promise<string | null> {
  try {
    const response = await fetch(`${siteUrl()}/index.html`, {
      signal: AbortSignal.timeout(TEMPLATE_TIMEOUT_MS),
    });
    return response.ok ? await response.text() : null;
  } catch (error) {
    console.error('seo template:', error instanceof Error ? error.message : error);
    return null;
  }
}

const escapeRegExp = (value: string) => value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function setMeta(html: string, attr: 'name' | 'property', key: string, content: string): string {
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  const pattern = new RegExp(`<meta\\s[^>]*?\\b${attr}="${escapeRegExp(key)}"[^>]*>`);
  return pattern.test(html)
    ? html.replace(pattern, () => tag)
    : html.replace('</head>', () => `    ${tag}\n  </head>`);
}

function setCanonical(html: string, href: string): string {
  const tag = `<link rel="canonical" href="${escapeHtml(href)}" />`;
  return html.replace(/<link\s[^>]*rel="canonical"[^>]*>/, () => tag);
}

function withPostMeta(template: string, post: PostMeta, slug: string): string {
  const base = siteUrl();
  const url = `${base}/aktualnosci/${encodeURIComponent(slug)}`;
  const title = `${post.title} | ${SITE_TITLE_SUFFIX}`;

  let html = template.replace(
    /<title>[\s\S]*?<\/title>/,
    () => `<title>${escapeHtml(title)}</title>`,
  );
  html = setCanonical(html, url);
  html = setMeta(html, 'property', 'og:type', 'article');
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', title);

  if (post.excerpt) {
    html = setMeta(html, 'name', 'description', post.excerpt);
    html = setMeta(html, 'property', 'og:description', post.excerpt);
    html = setMeta(html, 'name', 'twitter:description', post.excerpt);
  }

  if (post.cover_url) {
    // Okładka wpisu jako obraz podglądu; `resize=cover` gwarantuje deklarowane wymiary.
    const image = `${post.cover_url}?width=${OG_IMAGE_SIZE.width}&height=${OG_IMAGE_SIZE.height}&resize=cover&quality=80`;
    html = setMeta(html, 'property', 'og:image', image);
    html = setMeta(html, 'property', 'og:image:width', String(OG_IMAGE_SIZE.width));
    html = setMeta(html, 'property', 'og:image:height', String(OG_IMAGE_SIZE.height));
    html = setMeta(html, 'name', 'twitter:image', image);
  }
  return html;
}

/** Gdy nie uda się pobrać szablonu, robot i tak dostaje komplet meta tagów. */
function minimalPage(post: PostMeta, slug: string): string {
  const url = `${siteUrl()}/aktualnosci/${encodeURIComponent(slug)}`;
  const title = escapeHtml(`${post.title} | ${SITE_TITLE_SUFFIX}`);
  const lines = [
    `<title>${title}</title>`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
  ];
  if (post.excerpt) {
    lines.push(`<meta name="description" content="${escapeHtml(post.excerpt)}" />`);
    lines.push(`<meta property="og:description" content="${escapeHtml(post.excerpt)}" />`);
  }
  if (post.cover_url) {
    lines.push(`<meta property="og:image" content="${escapeHtml(post.cover_url)}" />`);
  }
  return `<!doctype html>\n<html lang="pl"><head><meta charset="UTF-8" />${lines.join('')}</head><body></body></html>\n`;
}

async function postPage(slug: string, res: ServerResponse) {
  const send = (status: number, html: string) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(html);
  };

  const [template, post] = await Promise.all([
    loadTemplate(),
    slug.length > 0 && slug.length <= MAX_SLUG_LENGTH ? loadPostMeta(slug) : null,
  ]);

  // Brak wpisu: 404 (nie „soft 404”), ale z normalnym HTML, żeby aplikacja pokazała swój ekran błędu.
  if (post === null)
    return send(
      404,
      template ?? minimalPage({ title: 'Nie znaleziono', excerpt: null, cover_url: null }, slug),
    );
  // Błąd bazy: oddajemy zwykły szablon (200), żeby przejściowa awaria nie wyrzuciła strony z indeksu.
  if (post === 'error') return send(200, template ?? '<!doctype html><html lang="pl"></html>');

  return send(200, template ? withPostMeta(template, post, slug) : minimalPage(post, slug));
}

async function sitemap(res: ServerResponse) {
  const base = siteUrl();
  const entries = SITEMAP_PATHS.map((path) => urlEntry(`${base}${path === '/' ? '/' : path}`));

  const client = db();
  if (client) {
    const { data, error } = await client
      .from('posts')
      .select('slug, updated_at, published_at')
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false });
    if (error) console.error('sitemap:', error.message);
    for (const post of (data as PostRow[] | null) ?? []) {
      entries.push(
        urlEntry(
          `${base}/aktualnosci/${encodeURIComponent(post.slug)}`,
          post.updated_at ?? post.published_at,
        ),
      );
    }
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate`);
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`,
  );
}
