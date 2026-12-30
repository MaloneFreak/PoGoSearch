import { SUPPORTED_LANGS, UI_LANGS } from '../data/keywords.js';
import { sanitizeState } from './queryEngine.js';

export const PREFS_KEY = 'pogosearch_prefs_v1';
const SAVED_KEY = 'pogosearch_saved_v1';
const CSV_KEY = 'pogosearch_csv_v1';
const DRAFT_KEY = 'pogosearch_draft_v1';
const TYPED_KEY = 'pogosearch_typed_v1';
const RAIDS_KEY = 'pogosearch_raids_v1';
const CANDY_KEY = 'pogosearch_candy_v1';

/**
 * What the recovery screen clears when the app keeps breaking. Never the saved searches or the
 * Pokémon the person typed.
 */
export const RESET_KEYS = [DRAFT_KEY, CSV_KEY, RAIDS_KEY];

function browserLocales(languages) {
  if (Array.isArray(languages)) return languages;
  if (typeof languages === 'string' && languages) return [languages];
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? [...navigator.languages] : [navigator.language];
}

/**
 * Picks the best initial interface language from the browser's preferred locales,
 * falling back to English when none of the supported languages match.
 */
export function detectDefaultLang(languages = null) {
  for (const tag of browserLocales(languages)) {
    if (typeof tag !== 'string') continue;
    const base = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (UI_LANGS.includes(base)) return base;
  }
  return 'en';
}

/**
 * Game language that goes with an interface language. Spanish has two versions in the game:
 * a Spanish locale from outside Spain (es-MX, es-AR, es-419...) means Latin America.
 */
export function gameLangFor(uiLang, languages = null) {
  if (uiLang !== 'es') return uiLang;
  const spanish = browserLocales(languages).find((tag) => /^es\b/i.test(tag ?? ''));
  return spanish && !/^es([-_]es)?$/i.test(spanish.trim()) ? 'es419' : 'es';
}

// The storage comes from a function because just touching it throws when the browser blocks it.
function safeRead(key, fallback, getStorage = () => localStorage) {
  try {
    const raw = getStorage().getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value, getStorage = () => localStorage) {
  try {
    getStorage().setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadPrefs(languages = null) {
  const defaultLang = detectDefaultLang(languages);
  const stored = safeRead(PREFS_KEY, null);
  const merged = {
    uiLang: defaultLang,
    searchLang: gameLangFor(defaultLang, languages),
    syncLang: true,
    theme: 'light',
    ...(stored && typeof stored === 'object' ? stored : {}),
  };
  if (!UI_LANGS.includes(merged.uiLang)) merged.uiLang = defaultLang;
  if (!SUPPORTED_LANGS.includes(merged.searchLang)) merged.searchLang = gameLangFor(merged.uiLang, languages);
  return merged;
}

/** True when this device already chose its languages, so a link must not change them. */
export function hasStoredPrefs() {
  return safeRead(PREFS_KEY, null) !== null;
}

export function savePrefs(prefs) {
  return safeWrite(PREFS_KEY, prefs);
}

export function loadSavedQueries() {
  const list = safeRead(SAVED_KEY, []);
  return Array.isArray(list) ? list.filter((item) => item?.id && Array.isArray(item.state?.clauses)) : [];
}

export function saveSavedQueries(list) {
  return safeWrite(SAVED_KEY, list);
}

/**
 * The search that was being built when the page closed, or null. Each tab keeps its own copy, so a
 * link opened in another tab does not replace it. A new tab or the installed app gets the last one.
 */
export function loadDraft() {
  return (
    sanitizeState(safeRead(DRAFT_KEY, null, () => sessionStorage)) ?? sanitizeState(safeRead(DRAFT_KEY, null))
  );
}

export function saveDraft(state) {
  safeWrite(DRAFT_KEY, state, () => sessionStorage);
  safeWrite(DRAFT_KEY, state);
}

export function loadStoredCsv() {
  return safeRead(CSV_KEY, null);
}

export function saveStoredCsv(payload) {
  if (!payload) {
    try {
      localStorage.removeItem(CSV_KEY);
    } catch {
      // ignore
    }
    return true;
  }
  return safeWrite(CSV_KEY, payload);
}

/** Pokémon typed in the app, unchecked (see cleanTypedList), or null when there is nothing to read. */
export function loadTypedPokemon() {
  return safeRead(TYPED_KEY, null);
}

export function saveTypedPokemon(list) {
  keepStorage();
  return safeWrite(TYPED_KEY, list);
}

/** Asks the browser not to clear this data when the phone runs out of space. */
async function keepStorage() {
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // the browser decides on its own
  }
}

/** Earlier stages the person ticked or unticked by hand on the candy card: { dex: boolean }. */
export function loadCandyChoices() {
  const stored = safeRead(CANDY_KEY, null);
  return Object.fromEntries(Object.entries(stored ?? {}).filter(([dex, value]) => Number(dex) > 0 && typeof value === 'boolean'));
}

export function saveCandyChoices(choices) {
  return safeWrite(CANDY_KEY, choices);
}

/** Last raid list downloaded, to show without internet: { list, savedAt } or null. */
export function loadRaidList() {
  const stored = safeRead(RAIDS_KEY, null);
  return Number.isFinite(stored?.savedAt) ? stored : null;
}

export function saveRaidList(list, savedAt) {
  return safeWrite(RAIDS_KEY, { list, savedAt });
}

function newSavedId() {
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Builds a saved search. Also used for backups, so every field is checked. */
export function createSavedItem({ name, notes = '', state, createdAt }) {
  const date = new Date(createdAt ?? Date.now());
  return {
    id: newSavedId(),
    name: String(name).trim().slice(0, 120),
    notes: String(notes ?? '').trim().slice(0, 400),
    state,
    createdAt: (Number.isNaN(date.getTime()) ? new Date() : date).toISOString(),
  };
}

export function validateImportedSaved(data) {
  if (!Array.isArray(data)) return null;
  const cleaned = [];
  for (const item of data) {
    const state = sanitizeState(item?.state);
    if (!state?.clauses.length || !item.name) continue;
    cleaned.push(createSavedItem({ ...item, state }));
  }
  return cleaned;
}
