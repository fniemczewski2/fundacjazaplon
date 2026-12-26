import { supabase } from './supabase';
import { postJson } from './api';
import type { ToolsAccess, ToolsConfig } from '../../shared/toolsAccess';

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesja wygasła. Zaloguj się ponownie.');
  return token;
}

async function call<T>(body: Record<string, unknown>, fallbackError: string): Promise<T> {
  return postJson<T>('/api/staff', body, fallbackError, await accessToken());
}

/** Czy zalogowana osoba może korzystać z narzędzi i które są wyłączone. */
export const fetchToolsAccess = () =>
  call<ToolsAccess>({ action: 'tools-me' }, 'Nie udało się sprawdzić dostępu do narzędzi.');

export const fetchToolsConfig = () =>
  call<ToolsConfig>({ action: 'tools-get' }, 'Nie udało się wczytać ustawień narzędzi.');

/** Ustawia albo resetuje hasło gościa (tylko super administrator; adres musi być na zapisanej liście). */
export const setGuestPassword = (email: string, password: string) =>
  call<{ ok: true; created: boolean }>(
    { action: 'tools-guest-password', email, password },
    'Nie udało się ustawić hasła.',
  );

export const saveToolsConfig = (config: ToolsConfig) =>
  call<ToolsConfig>({ action: 'tools-save', config }, 'Nie udało się zapisać ustawień narzędzi.');
