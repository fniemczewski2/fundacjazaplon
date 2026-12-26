import type { ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authenticateStaff, identifyUser, superAdminEmail } from './auth.js';
import { sendJson, shorten, type ApiRequest, type JsonObject } from './http.js';
import { logSecurityEvent } from './securityEvents.js';
import {
  DEFAULT_TOOLS_CONFIG,
  evaluateAccess,
  isGuestEmail,
  MANAGE_TOOLS_ROLE,
  sanitizeConfig,
  validGuestPassword,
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

const USER_PAGES = 10;
const USER_PER_PAGE = 200;

/** Szuka konta w Supabase Auth po adresie (brak wyszukiwania po e-mailu w API administracyjnym). */
async function findAuthUserId(db: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= USER_PAGES; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: USER_PER_PAGE });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < USER_PER_PAGE) break;
  }
  return null;
}

/**
 * Ustawia albo resetuje hasło gościa (konto spoza domeny, które jest na zapisanej liście osób z dostępem).
 * Adres jest oznaczany jako potwierdzony, bo o dostępie decyduje lista, a nie wiadomość weryfikacyjna.
 */
async function setGuestPassword(
  db: SupabaseClient,
  email: string,
  password: string,
): Promise<{ created: boolean }> {
  const listed = await db.from('tools_access').select('email').eq('email', email).maybeSingle();
  if (listed.error) throw listed.error;
  if (!listed.data)
    throw new GuestPasswordError(409, 'Najpierw zapisz adres na liście osób z dostępem.');

  const id = await findAuthUserId(db, email);
  const result = id
    ? await db.auth.admin.updateUserById(id, { password, email_confirm: true })
    : await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (result.error) {
    if (result.error.status === 422) {
      throw new GuestPasswordError(400, 'Hasło nie spełnia wymagań ustawionych w Supabase.');
    }
    throw result.error;
  }
  return { created: !id };
}

class GuestPasswordError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type ToolsAction = 'tools-me' | 'tools-get' | 'tools-save' | 'tools-guest-password';

export const isToolsAction = (action: unknown): action is ToolsAction =>
  action === 'tools-me' ||
  action === 'tools-get' ||
  action === 'tools-save' ||
  action === 'tools-guest-password';

/**
 * Dostęp do beta-wersji narzędzi (wywoływany z /api/staff, żeby nie zwiększać liczby funkcji Vercel).
 * - `tools-me`: każda zalogowana osoba z potwierdzonym adresem (także spoza domeny organizacji); odpowiedź mówi,
 *   czy wolno jej korzystać i które narzędzia są wyłączone. Przy błędzie odczytu ustawień dostęp jest zamknięty.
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
      const identity = await identifyUser(req, res, 'narzedzia', { allowExternal: true });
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

    if (action === 'tools-guest-password') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!isGuestEmail(email) || email === superAdminEmail()) {
        sendJson(res, 400, {
          error: 'Hasło można ustawić tylko gościowi spoza domeny organizacji.',
        });
        return;
      }
      if (!validGuestPassword(body.password)) {
        sendJson(res, 400, { error: 'Hasło musi mieć od 12 do 72 znaków.' });
        return;
      }
      const { created } = await setGuestPassword(staff.db, email, body.password);
      await logSecurityEvent(staff.db, req, 'guest_password_set', {
        by: staff.adminEmail,
        target: email,
        created,
      });
      sendJson(res, 200, { ok: true, created });
      return;
    }

    if (action === 'tools-save') {
      const config = sanitizeConfig(body.config);
      if (!config) {
        sendJson(res, 400, {
          error: 'Nieprawidłowe ustawienia. Sprawdź adresy e-mail.',
        });
        return;
      }
      await saveConfig(staff.db, config, staff.adminEmail);
    }
    sendJson(res, 200, await loadConfig(staff.db));
  } catch (error) {
    if (error instanceof GuestPasswordError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    console.error('narzedzia:', shorten(error));
    sendJson(res, 500, {
      error: isMissingTable(error)
        ? 'Brak tabel w bazie. Uruchom migrację 20261220000000_tools_beta.sql.'
        : 'Nie udało się wykonać operacji. Spróbuj ponownie.',
    });
  }
}
