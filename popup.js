import { CONFIG } from './config.js';
import {
  CurrencyApiError,
  FALLBACK_CURRENCIES,
  STORAGE_KEYS,
  clearRatesCache,
  convertAmount,
  formatConvertedValue,
  formatUnitRate,
  getLatestRates,
  getSupportedCurrencies,
  isValidConfiguredKey,
  parseAmountInput,
  resolveApiKey,
  saveUserApiKey,
} from './services/currencyApi.js';
import { getStorage, setStorage } from './services/storage.js';

const state = {
  currencies: [...FALLBACK_CURRENCIES],
  currencyMap: new Map(FALLBACK_CURRENCIES.map((c) => [c.code, c])),
  from: CONFIG.DEFAULT_FROM,
  to: CONFIG.DEFAULT_TO,
  amountRaw: CONFIG.DEFAULT_AMOUNT,
  ratesData: null,
  activeDropdown: null,
};

const els = {
  refreshBtn: document.getElementById('refreshBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  apiKeyPanel: document.getElementById('apiKeyPanel'),
  apiKeyForm: document.getElementById('apiKeyForm'),
  apiKeyInput: document.getElementById('apiKeyInput'),
  toggleKeyVisibilityBtn: document.getElementById('toggleKeyVisibilityBtn'),
  apiKeySourceHint: document.getElementById('apiKeySourceHint'),
  clearKeyBtn: document.getElementById('clearKeyBtn'),
  statusBanner: document.getElementById('statusBanner'),

  fromSelectBtn: document.getElementById('fromSelectBtn'),
  fromDropdown: document.getElementById('fromDropdown'),
  fromSearchInput: document.getElementById('fromSearchInput'),
  fromOptionsList: document.getElementById('fromOptionsList'),
  fromCodeBadge: document.getElementById('fromCodeBadge'),
  fromCodeText: document.getElementById('fromCodeText'),
  fromNameText: document.getElementById('fromNameText'),

  toSelectBtn: document.getElementById('toSelectBtn'),
  toDropdown: document.getElementById('toDropdown'),
  toSearchInput: document.getElementById('toSearchInput'),
  toOptionsList: document.getElementById('toOptionsList'),
  toCodeBadge: document.getElementById('toCodeBadge'),
  toCodeText: document.getElementById('toCodeText'),
  toNameText: document.getElementById('toNameText'),

  amountInput: document.getElementById('amountInput'),
  clearAmountBtn: document.getElementById('clearAmountBtn'),
  swapBtn: document.getElementById('swapBtn'),
  resultDisplay: document.getElementById('resultDisplay'),
  copyResultBtn: document.getElementById('copyResultBtn'),
  unitRateText: document.getElementById('unitRateText'),
  inverseRateText: document.getElementById('inverseRateText'),
  updateMetaText: document.getElementById('updateMetaText'),
};

function showBanner(message, type = 'error') {
  if (!message) {
    els.statusBanner.className = 'status-banner hidden';
    els.statusBanner.textContent = '';
    return;
  }
  els.statusBanner.className = `status-banner ${type}`;
  els.statusBanner.textContent = message;
}

function setLoading(isLoading) {
  els.refreshBtn.disabled = isLoading;
  els.refreshBtn.classList.toggle('spinning', isLoading);
}

async function savePreferences() {
  await setStorage({
    [STORAGE_KEYS.PREFS]: {
      from: state.from,
      to: state.to,
      amountRaw: state.amountRaw,
    },
  });
}

function getCurrencyInfo(code) {
  return (
    state.currencyMap.get(code) || {
      code,
      name: code,
    }
  );
}

function updateSelectedCurrencyUI() {
  const fromInfo = getCurrencyInfo(state.from);
  const toInfo = getCurrencyInfo(state.to);

  els.fromCodeBadge.textContent = fromInfo.code.slice(0, 4);
  els.fromCodeText.textContent = fromInfo.code;
  els.fromNameText.textContent = fromInfo.name;

  els.toCodeBadge.textContent = toInfo.code.slice(0, 4);
  els.toCodeText.textContent = toInfo.code;
  els.toNameText.textContent = toInfo.name;
}

function formatUpdatedTime(ratesData) {
  if (!ratesData) return 'Chưa có dữ liệu tỷ giá';
  const sourceLabel = ratesData.stale
    ? 'Cache cũ (mất mạng)'
    : ratesData.fromCache
    ? 'Từ bộ nhớ đệm'
    : 'Trực tiếp từ API';

  if (ratesData.apiDate) {
    const shortDate = ratesData.apiDate.replace('+00', ' UTC');
    return `${sourceLabel} · ${shortDate}`;
  }

  const fetched = new Date(ratesData.fetchedAt);
  return `${sourceLabel} · ${fetched.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function renderConversion() {
  const amount = parseAmountInput(state.amountRaw);
  const ratesData = state.ratesData;

  if (!ratesData || !ratesData.rates) {
    els.resultDisplay.textContent = '—';
    els.unitRateText.textContent = `1 ${state.from} = — ${state.to}`;
    els.inverseRateText.textContent = `1 ${state.to} = — ${state.from}`;
    els.updateMetaText.textContent = 'Chưa có dữ liệu tỷ giá';
    return;
  }

  if (amount === null) {
    els.resultDisplay.textContent = 'Số không hợp lệ';
    return;
  }

  const conversion = convertAmount(
    amount,
    state.from,
    state.to,
    ratesData.rates,
    ratesData.base
  );

  if (!conversion) {
    els.resultDisplay.textContent = 'Không có tỷ giá';
    els.unitRateText.textContent = `Không tìm thấy tỷ giá cho ${state.from}/${state.to}`;
    els.inverseRateText.textContent = '';
    els.updateMetaText.textContent = formatUpdatedTime(ratesData);
    return;
  }

  els.resultDisplay.textContent = formatConvertedValue(conversion.converted, state.to);
  els.unitRateText.textContent = `1 ${state.from} = ${formatUnitRate(conversion.unitRate)} ${state.to}`;
  els.inverseRateText.textContent = `1 ${state.to} = ${formatUnitRate(conversion.inverseRate)} ${state.from}`;
  els.updateMetaText.textContent = formatUpdatedTime(ratesData);
}

function renderDropdownList(side, query = '') {
  const listEl = side === 'from' ? els.fromOptionsList : els.toOptionsList;
  const selectedCode = side === 'from' ? state.from : state.to;
  const normalizedQuery = query.trim().toLowerCase();

  let filtered = state.currencies;
  if (normalizedQuery) {
    filtered = state.currencies.filter(
      (item) =>
        item.code.toLowerCase().includes(normalizedQuery) ||
        item.name.toLowerCase().includes(normalizedQuery)
    );
  }

  // Giới hạn 80 mục mỗi lần render để dropdown mượt ngay cả với 1.000+ tiền tệ
  const visibleItems = filtered.slice(0, 80);
  listEl.innerHTML = '';

  if (visibleItems.length === 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'dropdown-empty';
    emptyLi.textContent = 'Không tìm thấy đơn vị tiền phù hợp';
    listEl.appendChild(emptyLi);
    return;
  }

  for (const item of visibleItems) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dropdown-item${item.code === selectedCode ? ' selected' : ''}`;
    btn.dataset.code = item.code;

    const left = document.createElement('span');
    left.className = 'dropdown-item-left';

    const codeSpan = document.createElement('span');
    codeSpan.className = 'dropdown-code';
    codeSpan.textContent = item.code;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'dropdown-name';
    nameSpan.textContent = item.name;

    left.appendChild(codeSpan);
    left.appendChild(nameSpan);
    btn.appendChild(left);

    if (item.code === selectedCode) {
      const check = document.createElement('span');
      check.textContent = '✓';
      btn.appendChild(check);
    }

    btn.addEventListener('click', () => {
      if (side === 'from') {
        state.from = item.code;
      } else {
        state.to = item.code;
      }
      closeDropdowns();
      updateSelectedCurrencyUI();
      renderConversion();
      savePreferences();
    });

    li.appendChild(btn);
    listEl.appendChild(li);
  }
}

function openDropdown(side) {
  const isSame = state.activeDropdown === side;
  closeDropdowns();
  if (isSame) return;

  state.activeDropdown = side;
  const dropdownEl = side === 'from' ? els.fromDropdown : els.toDropdown;
  const triggerEl = side === 'from' ? els.fromSelectBtn : els.toSelectBtn;
  const searchEl = side === 'from' ? els.fromSearchInput : els.toSearchInput;

  searchEl.value = '';
  renderDropdownList(side, '');
  dropdownEl.classList.remove('hidden');
  triggerEl.setAttribute('aria-expanded', 'true');
  searchEl.focus();
}

function closeDropdowns() {
  state.activeDropdown = null;
  els.fromDropdown.classList.add('hidden');
  els.toDropdown.classList.add('hidden');
  els.fromSelectBtn.setAttribute('aria-expanded', 'false');
  els.toSelectBtn.setAttribute('aria-expanded', 'false');
}

async function refreshApiKeyUI() {
  const stored = await getStorage([STORAGE_KEYS.API_KEY]);
  const userKey = stored[STORAGE_KEYS.API_KEY] || '';
  const resolved = await resolveApiKey();

  els.apiKeyInput.value = userKey;
  if (resolved.source === 'storage') {
    els.apiKeySourceHint.textContent = 'Đang dùng key đã lưu trong trình duyệt.';
  } else if (resolved.source === 'config') {
    els.apiKeySourceHint.textContent = 'Đang dùng key trong file config.js.';
  } else {
    els.apiKeySourceHint.textContent = 'Chưa cấu hình API key.';
  }
}

function toggleApiKeyPanel(forceOpen) {
  const shouldOpen =
    typeof forceOpen === 'boolean'
      ? forceOpen
      : els.apiKeyPanel.classList.contains('hidden');
  els.apiKeyPanel.classList.toggle('hidden', !shouldOpen);
  if (shouldOpen) {
    els.apiKeyInput.focus();
  }
}

async function loadRates(forceRefresh = false) {
  setLoading(true);
  try {
    const ratesData = await getLatestRates(forceRefresh);
    state.ratesData = ratesData;

    if (ratesData.stale) {
      showBanner(
        'Không kết nối được mạng, đang hiển thị tỷ giá đã lưu trước đó.',
        'warning'
      );
    } else {
      showBanner('');
    }
    renderConversion();
  } catch (err) {
    if (err instanceof CurrencyApiError && err.code === 'MISSING_API_KEY') {
      showBanner(err.message, 'warning');
      toggleApiKeyPanel(true);
    } else if (err instanceof CurrencyApiError && err.code === 'INVALID_API_KEY') {
      showBanner(err.message, 'error');
      toggleApiKeyPanel(true);
    } else {
      showBanner(err.message || 'Không thể tải tỷ giá từ CurrencyFreaks.', 'error');
    }
    renderConversion();
  } finally {
    setLoading(false);
  }
}

async function loadCurrencies() {
  const { currencies } = await getSupportedCurrencies(false);
  if (Array.isArray(currencies) && currencies.length > 0) {
    state.currencies = currencies;
    state.currencyMap = new Map(currencies.map((c) => [c.code, c]));
    updateSelectedCurrencyUI();
  }
}

function bindEvents() {
  els.fromSelectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openDropdown('from');
  });

  els.toSelectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openDropdown('to');
  });

  els.fromSearchInput.addEventListener('input', (e) => {
    renderDropdownList('from', e.target.value);
  });

  els.toSearchInput.addEventListener('input', (e) => {
    renderDropdownList('to', e.target.value);
  });

  els.fromDropdown.addEventListener('click', (e) => e.stopPropagation());
  els.toDropdown.addEventListener('click', (e) => e.stopPropagation());

  document.addEventListener('click', () => closeDropdowns());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDropdowns();
  });

  els.amountInput.addEventListener('input', (e) => {
    state.amountRaw = e.target.value;
    renderConversion();
    savePreferences();
  });

  els.clearAmountBtn.addEventListener('click', () => {
    state.amountRaw = '';
    els.amountInput.value = '';
    els.amountInput.focus();
    renderConversion();
    savePreferences();
  });

  document.querySelectorAll('.chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.amount || '100';
      state.amountRaw = val;
      els.amountInput.value = val;
      renderConversion();
      savePreferences();
    });
  });

  els.swapBtn.addEventListener('click', () => {
    const prevFrom = state.from;
    state.from = state.to;
    state.to = prevFrom;
    updateSelectedCurrencyUI();
    renderConversion();
    savePreferences();
  });

  els.copyResultBtn.addEventListener('click', async () => {
    const text = els.resultDisplay.textContent;
    if (!text || text === '—' || text === 'Số không hợp lệ' || text === 'Không có tỷ giá') {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      els.copyResultBtn.textContent = 'Đã chép';
      setTimeout(() => {
        els.copyResultBtn.textContent = 'Sao chép';
      }, 1200);
    } catch {
      showBanner('Không thể sao chép tự động vào clipboard.', 'warning');
    }
  });

  els.refreshBtn.addEventListener('click', () => {
    loadRates(true);
  });

  els.settingsBtn.addEventListener('click', () => {
    toggleApiKeyPanel();
  });

  els.toggleKeyVisibilityBtn.addEventListener('click', () => {
    const isPassword = els.apiKeyInput.type === 'password';
    els.apiKeyInput.type = isPassword ? 'text' : 'password';
    els.toggleKeyVisibilityBtn.textContent = isPassword ? 'Ẩn' : 'Hiện';
  });

  els.apiKeyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = els.apiKeyInput.value.trim();
    if (!isValidConfiguredKey(key)) {
      showBanner('Vui lòng nhập API key hợp lệ trước khi lưu.', 'warning');
      return;
    }
    await saveUserApiKey(key);
    await clearRatesCache();
    await refreshApiKeyUI();
    toggleApiKeyPanel(false);
    showBanner('Đã lưu API key. Đang tải tỷ giá mới nhất...', 'success');
    await loadRates(true);
  });

  els.clearKeyBtn.addEventListener('click', async () => {
    await saveUserApiKey('');
    await clearRatesCache();
    state.ratesData = null;
    await refreshApiKeyUI();
    renderConversion();
    showBanner('Đã xóa API key lưu trong trình duyệt.', 'warning');
  });
}

async function init() {
  const stored = await getStorage([STORAGE_KEYS.PREFS]);
  const prefs = stored[STORAGE_KEYS.PREFS];
  if (prefs) {
    if (prefs.from) state.from = prefs.from;
    if (prefs.to) state.to = prefs.to;
    if (typeof prefs.amountRaw === 'string') state.amountRaw = prefs.amountRaw;
  }

  els.amountInput.value = state.amountRaw;
  updateSelectedCurrencyUI();
  bindEvents();

  await refreshApiKeyUI();
  await Promise.all([loadCurrencies(), loadRates(false)]);
}

init();
