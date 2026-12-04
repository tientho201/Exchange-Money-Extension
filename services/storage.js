/**
 * Lớp lưu trữ trừu tượng dùng chrome.storage.local (fallback localStorage khi chạy ngoài extension).
 */
const hasChromeStorage =
  typeof chrome !== 'undefined' &&
  chrome.storage &&
  chrome.storage.local;

export async function getStorage(keys) {
  if (hasChromeStorage) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (result) => resolve(result || {}));
    });
  }

  const keyList = Array.isArray(keys) ? keys : [keys];
  const output = {};
  for (const key of keyList) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw !== null && raw !== undefined) {
        output[key] = JSON.parse(raw);
      }
    } catch {
      // Bỏ qua lỗi parse ở môi trường không hỗ trợ
    }
  }
  return output;
}

export async function setStorage(items) {
  if (hasChromeStorage) {
    return new Promise((resolve) => {
      chrome.storage.local.set(items, () => resolve());
    });
  }

  for (const [key, value] of Object.entries(items)) {
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(value));
    } catch {
      // Bỏ qua nếu vượt quota hoặc không có localStorage
    }
  }
}

export async function removeStorage(keys) {
  if (hasChromeStorage) {
    return new Promise((resolve) => {
      chrome.storage.local.remove(keys, () => resolve());
    });
  }

  const keyList = Array.isArray(keys) ? keys : [keys];
  for (const key of keyList) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Bỏ qua
    }
  }
}
