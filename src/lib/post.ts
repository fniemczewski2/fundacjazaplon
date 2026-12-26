// src/lib/post.ts
import { supabase } from './supabase';
import { uploadToMedia } from './media';
import { toSafeSlug } from './utils/text';

export interface Post {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body_md: string;
  cover_url: string | null;
  published_at: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Pola potrzebne na listach (bez `body_md`, który bywa najcięższy). */
export const POST_SUMMARY_COLUMNS = 'id, title, slug, excerpt, cover_url, published_at';
export type PostSummary = Pick<
  Post,
  'id' | 'title' | 'slug' | 'excerpt' | 'cover_url' | 'published_at'
>;

export type PostsPage = { items: PostSummary[]; hasMore: boolean };

export type PostCreate = Omit<Post, 'id' | 'created_at' | 'updated_at'>;
export type PostUpdate = Partial<Omit<Post, 'id' | 'created_at' | 'updated_at'>>;

const NOT_FOUND_CODE = 'PGRST116';

/** Wszystkie wpisy (w tym szkice) - do użytku wyłącznie w panelu admina. */
export async function listPosts(): Promise<Post[]> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Post[]) ?? [];
}

/**
 * Tylko realnie opublikowane wpisy (`published_at` w przeszłości) - do użytku
 * na stronach publicznych. W przeciwieństwie do samego filtrowania "czy pole
 * jest niepuste", to poprawnie ukrywa też wpisy zaplanowane na przyszłość.
 * Stronicowanie: `from` to indeks pierwszego wpisu, `count` - liczba wpisów na stronę.
 */
export async function listPublishedPosts(from: number, count: number): Promise<PostsPage> {
  const nowIso = new Date().toISOString();
  // Pobieramy o jeden wpis więcej, żeby wiedzieć, czy jest następna strona (bez dodatkowego `count`).
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SUMMARY_COLUMNS)
    .lte('published_at', nowIso)
    .order('published_at', { ascending: false })
    .range(from, from + count);
  if (error) throw new Error(error.message);
  const rows = (data as PostSummary[]) ?? [];
  return { items: rows.slice(0, count), hasMore: rows.length > count };
}

export async function getPostById(id: string): Promise<Post | null> {
  const { data, error } = await supabase.from('posts').select('*').eq('id', id).single();
  if (error?.code === NOT_FOUND_CODE) return null;
  if (error) throw new Error(error.message);
  return (data as Post) ?? null;
}

export async function createPost(payload: PostCreate): Promise<Post> {
  const { data, error } = await supabase.from('posts').insert([payload]).select('*').single();
  if (error) throw new Error(error.message);
  return data as Post;
}

export async function updatePost(id: string, payload: PostUpdate): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Post;
}

export async function deletePost(id: string): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** Pojedynczy wpis po slugu, tylko jeśli już realnie opublikowany (patrz `listPublishedPosts`). */
export async function getPostBySlug(slug: string): Promise<Post | null> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .lte('published_at', nowIso)
    .single();

  if (error?.code === NOT_FOUND_CODE) return null;
  if (error) throw new Error(error.message);
  return data as Post;
}

export async function uploadPostCover(postId: string, file: File): Promise<string> {
  const url = await uploadToMedia(`posts/${postId}`, file);
  // od razu zapisz cover_url w rekordzie
  await updatePost(postId, { cover_url: url });
  return url;
}

export function slugify(input: string): string {
  return toSafeSlug(input);
}
