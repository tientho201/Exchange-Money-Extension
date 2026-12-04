import { CONFIG } from '../config.js';
import { getStorage, removeStorage, setStorage } from './storage.js';

export const STORAGE_KEYS = {
  API_KEY: 'cf_user_api_key',
  RATES_CACHE: 'cf_rates_cache',
  CURRENCIES_CACHE: 'cf_currencies_cache',
  PREFS: 'cf_user_prefs',
};

const PLACEHOLDER_KEYS = new Set([
  '',
  'YOUR_CURRENCYFREAKS_API_KEY',
  'YOUR_API_KEY',
  'PASTE_YOUR_API_KEY_HERE',
]);

/**
 * Danh sách dự phòng khi chưa tải được supported-currencies từ mạng.
 */
export const FALLBACK_CURRENCIES = [
  { code: 'USD', name: 'United States Dollar', countryCode: 'US', countryName: 'United States' },
  { code: 'VND', name: 'Vietnamese Dong', countryCode: 'VN', countryName: 'Vietnam' },
  { code: 'EUR', name: 'Euro', countryCode: 'EU', countryName: 'European Union' },
  { code: 'JPY', name: 'Japanese Yen', countryCode: 'JP', countryName: 'Japan' },
  { code: 'GBP', name: 'British Pound Sterling', countryCode: 'GB', countryName: 'United Kingdom' },
  { code: 'KRW', name: 'South Korean Won', countryCode: 'KR', countryName: 'South Korea' },
  { code: 'CNY', name: 'Chinese Yuan', countryCode: 'CN', countryName: 'China' },
  { code: 'SGD', name: 'Singapore Dollar', countryCode: 'SG', countryName: 'Singapore' },
  { code: 'AUD', name: 'Australian Dollar', countryCode: 'AU', countryName: 'Australia' },
  { code: 'CAD', name: 'Canadian Dollar', countryCode: 'CA', countryName: 'Canada' },
  { code: 'CHF', name: 'Swiss Franc', countryCode: 'CH', countryName: 'Switzerland' },
  { code: 'THB', name: 'Thai Baht', countryCode: 'TH', countryName: 'Thailand' },
  { code: 'TWD', name: 'New Taiwan Dollar', countryCode: 'TW', countryName: 'Taiwan' },
  { code: 'HKD', name: 'Hong Kong Dollar', countryCode: 'HK', countryName: 'Hong Kong' },
  { code: 'MYR', name: 'Malaysian Ringgit', countryCode: 'MY', countryName: 'Malaysia' },
  { code: 'IDR', name: 'Indonesian Rupiah', countryCode: 'ID', countryName: 'Indonesia' },
  { code: 'PHP', name: 'Philippine Peso', countryCode: 'PH', countryName: 'Philippines' },
  { code: 'INR', name: 'Indian Rupee', countryCode: 'IN', countryName: 'India' },
  { code: 'BTC', name: 'Bitcoin', countryCode: 'Crypto', countryName: 'Global' },
  { code: 'ETH', name: 'Ethereum', countryCode: 'Crypto', countryName: 'Global' },
  { code: 'XAU', name: 'Gold (Troy Ounce)', countryCode: 'Metal', countryName: 'Global' },
];

export class CurrencyApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = 'CurrencyApiError';
    this.code = code;
    this.status = status;
  }
}

export function isValidConfiguredKey(key) {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  return trimmed.length > 0 && !PLACEHOLDER_KEYS.has(trimmed);
}

/**
 * Lấy API key hiệu lực: ưu tiên key người dùng nhập trong UI, sau đó đến config.js.
 */
export async function resolveApiKey() {
  const stored = await getStorage([STORAGE_KEYS.API_KEY]);
  const userKey = stored[STORAGE_KEYS.API_KEY];
  if (isValidConfiguredKey(userKey)) {
    return { apiKey: userKey.trim(), source: 'storage' };
  }
  if (isValidConfiguredKey(CONFIG.DEFAULT_API_KEY)) {
    return { apiKey: CONFIG.DEFAULT_API_KEY.trim(), source: 'config' };
  }
  return { apiKey: '', source: 'none' };
}

export async function saveUserApiKey(apiKey) {
  const trimmed = (apiKey || '').trim();
  if (!trimmed) {
    await removeStorage([STORAGE_KEYS.API_KEY]);
    return;
  }
  await setStorage({ [STORAGE_KEYS.API_KEY]: trimmed });
}

export async function clearRatesCache() {
  await removeStorage([STORAGE_KEYS.RATES_CACHE]);
}

export function sortCurrencies(list) {
  const popularRank = new Map(
    CONFIG.POPULAR_CURRENCIES.map((code, index) => [code, index])
  );

  return [...list].sort((a, b) => {
    const rankA = popularRank.has(a.code) ? popularRank.get(a.code) : Number.MAX_SAFE_INTEGER;
    const rankB = popularRank.has(b.code) ? popularRank.get(b.code) : Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return a.code.localeCompare(b.code);
  });
}

function normalizeSupportedCurrencies(payload) {
  const map = payload?.supportedCurrenciesMap;
  if (!map || typeof map !== 'object') return [];

  const items = [];
  for (const [key, entry] of Object.entries(map)) {
    const code = (entry?.currencyCode || key || '').trim().toUpperCase();
    if (!code) continue;
    items.push({
      code,
      name: (entry?.currencyName || code).trim(),
      countryCode: (entry?.countryCode || '').trim(),
      countryName: (entry?.countryName || '').trim(),
    });
  }
  return sortCurrencies(items);
}

/**
 * Tải danh sách tiền tệ hỗ trợ từ CurrencyFreaks (không tốn API key).
 */
export async function getSupportedCurrencies(forceRefresh = false) {
  if (!forceRefresh) {
    const stored = await getStorage([STORAGE_KEYS.CURRENCIES_CACHE]);
    const cached = stored[STORAGE_KEYS.CURRENCIES_CACHE];
    if (
      cached &&
      Array.isArray(cached.items) &&
      cached.items.length > 0 &&
      Date.now() - cached.fetchedAt < CONFIG.CURRENCIES_CACHE_TTL_MS
    ) {
      return { currencies: cached.items, fromCache: true };
    }
  }

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/supported-currencies`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const currencies = normalizeSupportedCurrencies(data);
    if (currencies.length > 0) {
      await setStorage({
        [STORAGE_KEYS.CURRENCIES_CACHE]: {
          items: currencies,
          fetchedAt: Date.now(),
        },
      });
      return { currencies, fromCache: false };
    }
  } catch {
    // Dùng cache cũ nếu có, hoặc fallback danh sách phổ biến
    const stored = await getStorage([STORAGE_KEYS.CURRENCIES_CACHE]);
    const cached = stored[STORAGE_KEYS.CURRENCIES_CACHE];
    if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
      return { currencies: cached.items, fromCache: true };
    }
  }

  return { currencies: sortCurrencies(FALLBACK_CURRENCIES), fromCache: false, isFallback: true };
}

async function parseErrorResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const serverMessage = payload?.message || payload?.error || '';
  if (response.status === 401) {
    return new CurrencyApiError(
      'INVALID_API_KEY',
      'API key không hợp lệ hoặc chưa được kích hoạt. Vui lòng kiểm tra lại key CurrencyFreaks.',
      401
    );
  }
  if (response.status === 402 || response.status === 403) {
    return new CurrencyApiError(
      'PLAN_RESTRICTED',
      `Tài khoản hiện tại không hỗ trợ yêu cầu này (${serverMessage || response.status}).`,
      response.status
    );
  }
  if (response.status === 429) {
    return new CurrencyApiError(
      'QUOTA_EXCEEDED',
      'Đã vượt quá giới hạn lượt gọi API (gói Free tối đa 1.000 lượt/tháng).',
      429
    );
  }
  return new CurrencyApiError(
    'HTTP_ERROR',
    serverMessage ? `Lỗi API (${response.status}): ${serverMessage}` : `Lỗi kết nối API (HTTP ${response.status}).`,
    response.status
  );
}

/**
 * Lấy bảng tỷ giá mới nhất (mặc định base=USD để chạy ổn định trên cả gói Free và trả phí).
 */
export async function getLatestRates(forceRefresh = false) {
  const { apiKey, source } = await resolveApiKey();
  if (!apiKey) {
    throw new CurrencyApiError(
      'MISSING_API_KEY',
      'Chưa có CurrencyFreaks API key. Hãy nhập key trong phần Cài đặt hoặc file config.js.'
    );
  }

  const stored = await getStorage([STORAGE_KEYS.RATES_CACHE]);
  const cached = stored[STORAGE_KEYS.RATES_CACHE];

  if (
    !forceRefresh &&
    cached &&
    cached.rates &&
    Date.now() - cached.fetchedAt < CONFIG.RATES_CACHE_TTL_MS
  ) {
    return {
      ...cached,
      fromCache: true,
      keySource: source,
    };
  }

  const url = `${CONFIG.API_BASE_URL}/rates/latest?apikey=${encodeURIComponent(apiKey)}`;
  let response;
  try {
    response = await fetch(url);
  } catch {
    // Nếu rớt mạng nhưng còn cache cũ thì trả về kèm cờ stale
    if (cached && cached.rates) {
      return {
        ...cached,
        fromCache: true,
        stale: true,
        keySource: source,
      };
    }
    throw new CurrencyApiError(
      'NETWORK_ERROR',
      'Không thể kết nối đến api.currencyfreaks.com. Hãy kiểm tra mạng của bạn.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = await response.json();
  if (!data || typeof data.rates !== 'object') {
    throw new CurrencyApiError('INVALID_PAYLOAD', 'Dữ liệu tỷ giá trả về từ API không hợp lệ.');
  }

  const base = (data.base || 'USD').toUpperCase();
  const normalizedRates = { [base]: 1 };
  for (const [code, rawRate] of Object.entries(data.rates)) {
    const parsed = Number(rawRate);
    if (Number.isFinite(parsed) && parsed > 0) {
      normalizedRates[code.toUpperCase()] = parsed;
    }
  }

  const cacheRecord = {
    base,
    apiDate: data.date || '',
    rates: normalizedRates,
    fetchedAt: Date.now(),
  };

  await setStorage({ [STORAGE_KEYS.RATES_CACHE]: cacheRecord });

  return {
    ...cacheRecord,
    fromCache: false,
    keySource: source,
  };
}

/**
 * Chuyển đổi số tiền qua tỷ giá chéo dựa trên base (USD).
 */
export function convertAmount(amount, fromCode, toCode, rates, base = 'USD') {
  if (!Number.isFinite(amount) || amount < 0) return null;
  if (!rates || typeof rates !== 'object') return null;

  const from = (fromCode || '').toUpperCase();
  const to = (toCode || '').toUpperCase();
  const baseUpper = (base || 'USD').toUpperCase();

  if (!from || !to) return null;
  if (from === to) {
    return {
      converted: amount,
      unitRate: 1,
      inverseRate: 1,
    };
  }

  const fromRate = from === baseUpper ? 1 : Number(rates[from]);
  const toRate = to === baseUpper ? 1 : Number(rates[to]);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return null;
  }

  const unitRate = toRate / fromRate;
  const inverseRate = fromRate / toRate;
  const converted = amount * unitRate;

  return {
    converted,
    unitRate,
    inverseRate,
  };
}

export function parseAmountInput(rawValue) {
  if (typeof rawValue === 'number') {
    return Number.isFinite(rawValue) && rawValue >= 0 ? rawValue : null;
  }
  const cleaned = String(rawValue ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!cleaned) return 0;
  if (!/^\d*\.?\d*$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY', 'KRW', 'IDR', 'CLP', 'ISK', 'HUF']);

export function formatConvertedValue(value, currencyCode) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';

  const code = (currencyCode || '').toUpperCase();
  let maxFractionDigits = 2;

  if (Math.abs(value) < 0.0001) {
    maxFractionDigits = 8;
  } else if (Math.abs(value) < 1) {
    maxFractionDigits = 6;
  } else if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    maxFractionDigits = Math.abs(value) >= 100 ? 0 : 2;
  } else if (['BTC', 'ETH'].includes(code)) {
    maxFractionDigits = 6;
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatUnitRate(value) {
  if (!Number.isFinite(value)) return '—';
  let maxFractionDigits = 4;
  if (value < 0.0001) maxFractionDigits = 8;
  else if (value < 0.01) maxFractionDigits = 6;
  else if (value >= 1000) maxFractionDigits = 2;

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}
