/**
 * Cấu hình Extension Chuyển Đổi Tiền Tệ (CurrencyFreaks)
 *
 * BẠN CÓ THỂ DÁN API KEY VÀO ĐÂY (DEFAULT_API_KEY)
 * HOẶC NHẬP TRỰC TIẾP TRONG PHẦN CÀI ĐẶT (BIỂU TƯỢNG BÁNH RĂNG) TRÊN EXTENSION.
 *
 * Lấy API key miễn phí tại: https://currencyfreaks.com/
 */
export const CONFIG = {
  // Thay chuỗi bên dưới bằng API key thật của bạn từ currencyfreaks.com
  DEFAULT_API_KEY: 'Điền-Key-Ở-Đây',

  API_BASE_URL: 'https://api.currencyfreaks.com/v2.0',

  // Cặp tiền tệ mặc định khi mở lần đầu
  DEFAULT_FROM: 'USD',
  DEFAULT_TO: 'VND',
  DEFAULT_AMOUNT: '100',

  // Thời gian lưu cache (ms) để tránh tốn quota 1.000 lượt/tháng ở gói Free
  // 6 giờ = 6 * 60 * 60 * 1000
  RATES_CACHE_TTL_MS: 6 * 60 * 60 * 1000,

  // Danh sách tiền tệ ít thay đổi nên cache 7 ngày
  CURRENCIES_CACHE_TTL_MS: 7 * 24 * 60 * 60 * 1000,

  // Các mã tiền tệ phổ biến hiển thị ưu tiên ở đầu danh sách
  POPULAR_CURRENCIES: [
    'USD',
    'VND',
    'EUR',
    'JPY',
    'GBP',
    'KRW',
    'CNY',
    'SGD',
    'AUD',
    'CAD',
    'CHF',
    'THB',
    'TWD',
    'HKD',
    'BTC',
    'ETH',
    'XAU',
  ],
};
