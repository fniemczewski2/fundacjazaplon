import type { ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authenticateStaff, identifyUser } from './auth.js';
import { sendJson, shorten, type ApiRequest, type JsonObject } from './http.js';
import {
  DEFAULT_TOOLS_CONFIG,
  evaluateAccess,
  MANAGE_TOOLS_ROLE,
  sanitizeConfig,
  type ToolsConfig,
} from '../../shared/toolsAccess.js';

type SettingsRow = { enabled: boolean | null; disabled_tools: string[] | null };

/** Brak tabeli: migracja `tools_beta` nie została uruchomiona. */
const isMissingTable = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  ['42P01', 'PGRST205'].includes(String((error as { code?: unknown }).code));

async function loadConfig(db: SupabaseClient): Promise<ToolsConfig> {
  const [settings, access] = await Promise.all([
    db.from('tools_settings').select('enabled, disabled_tools').eq('id', 1).maybeSingle(),
    db.from('tools_access').select('email').order('email'),
  ]);
  if (settings.error) throw settings.error;
  if (access.error) throw access.error;
  const row = settings.data as SettingsRow | null;
  return {
    enabled: row?.enabled === true,
    disabledTools: row?.disabled_tools ?? [],
    allowed: ((access.data as { email: string }[] | null) ?? []).map((r) => r.email),
  };
}

/** Zapis w kolejności: ustawienia, dopisanie nowych adresów, usunięcie brakujących (awaria w połowie nie odcina nikogo). */
async function saveConfig(db: SupabaseClient, config: ToolsConfig, by: string): Promise<void> {
  const settings = await db.from('tools_settings').upsert({
    id: 1,
    enabled: config.enabled,
    disabled_tools: config.disabledTools,
    updated_at: new Date().toISOString(),
    updated_by: by,
  });
  if (settings.error) throw settings.error;

  const current = await db.from('tools_access').select('email');
  if (current.error) throw current.error;
  const existing = new Set(
    ((current.data as { email: string }[] | null) ?? []).map((r) => r.email),
  );

  const toAdd = config.allowed.filter((email) => !existing.has(email));
  if (toAdd.length > 0) {
    const added = await db
      .from('tools_access')
      .insert(toAdd.map((email) => ({ email, added_by: by })));
    if (added.error) throw added.error;
  }

  const toRemove = [...existing].filter((email) => !config.allowed.includes(email));
  if (toRemove.length > 0) {
    const removed = await db.from('tools_access').delete().in('email', toRemove);
    if (removed.error) throw removed.error;
  }
}

export type ToolsAction = 'tools-me' | 'tools-get' | 'tools-save';

export const isToolsAction = (action: unknown): action is ToolsAction =>
  action === 'tools-me' || action === 'tools-get' || action === 'tools-save';

/**
 * Dostęp do beta-wersji narzędzi (wywoływany z /api/staff, żeby nie zwiększać liczby funkcji Vercel).
 * - `tools-me`: każda zalogowana osoba z kontem w domenie organizacji; odpowiedź mówi, czy wolno jej korzystać
 *   i które narzędzia są wyłączone. Przy błędzie odczytu ustawień dostęp jest zamknięty.
 * - `tools-get` / `tools-save`: ustawienia, tylko dla roli z MANAGE_TOOLS_ROLE.
 */
export async function handleToolsAction(
  req: ApiRequest,
  res: ServerResponse,
  body: JsonObject,
  action: ToolsAction,
): Promise<void> {
  try {
    if (action === 'tools-me') {
      const identity = await identifyUser(req, res, 'narzedzia');
      if (!identity) return;
      let config = DEFAULT_TOOLS_CONFIG;
      try {
        config = await loadConfig(identity.db);
      } catch (error) {
        console.error('narzedzia: odczyt ustawień nie powiódł się:', shorten(error));
      }
      sendJson(res, 200, evaluateAccess(config, identity.email, identity.role));
      return;
    }

    const staff = await authenticateStaff(req, res, 'narzedzia', MANAGE_TOOLS_ROLE);
    if (!staff) return;

    if (action === 'tools-save') {
      const config = sanitizeConfig(body.config);
      if (!config) {
        sendJson(res, 400, {
          error: 'Nieprawidłowe ustawienia. Adresy muszą należeć do domeny organizacji.',
        });
        return;
      }
      await saveConfig(staff.db, config, staff.adminEmail);
    }
    sendJson(res, 200, await loadConfig(staff.db));
  } catch (error) {
    console.error('narzedzia:', shorten(error));
    sendJson(res, 500, {
      error: isMissingTable(error)
        ? 'Brak tabel w bazie. Uruchom migrację 20261220000000_tools_beta.sql.'
        : 'Nie udało się wykonać operacji. Spróbuj ponownie.',
    });
  }
}
