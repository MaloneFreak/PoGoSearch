import { SUPPORTED_LANGS, UI_LANGS } from '../data/keywords.js';
import { sanitizeState } from './queryEngine.js';

const PREFS_KEY = 'pogosearch_prefs_v1';
const SAVED_KEY = 'pogosearch_saved_v1';
const CSV_KEY = 'pogosearch_csv_v1';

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

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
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
