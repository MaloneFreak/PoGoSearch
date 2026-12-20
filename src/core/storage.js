const PREFS_KEY = 'pogosearch_prefs_v1';
const SAVED_KEY = 'pogosearch_saved_v1';
const CSV_KEY = 'pogosearch_csv_v1';

const DEFAULT_PREFS = {
  uiLang: 'pt',
  searchLang: 'pt',
  syncLang: true,
  theme: 'light',
};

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

export function loadPrefs() {
  const stored = safeRead(PREFS_KEY, null);
  return { ...DEFAULT_PREFS, ...(stored || {}) };
}

export function savePrefs(prefs) {
  return safeWrite(PREFS_KEY, prefs);
}

export function loadSavedQueries() {
  const list = safeRead(SAVED_KEY, []);
  return Array.isArray(list) ? list : [];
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
  // Keep stored CSV compact (avoid exceeding typical ~5MB quota)
  if (payload.rawText && payload.rawText.length > 1_500_000) return false;
  return safeWrite(CSV_KEY, payload);
}

export function validateImportedSaved(data) {
  if (!Array.isArray(data)) return null;
  const cleaned = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    if (!item.name || !item.state || !Array.isArray(item.state.clauses)) continue;
    cleaned.push({
      id: typeof item.id === 'string' ? item.id : `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: String(item.name).slice(0, 120),
      notes: item.notes ? String(item.notes).slice(0, 400) : '',
      state: {
        mode: item.state.mode === 'friends' ? 'friends' : 'storage',
        clauses: item.state.clauses,
      },
      createdAt: item.createdAt || new Date().toISOString(),
    });
  }
  return cleaned;
}
