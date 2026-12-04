# CurrencyFreaks Exchange Converter (Browser Extension)

Extension trình duyệt (Chrome / Edge Manifest V3) chuyển đổi tiền tệ trực tiếp từ API **CurrencyFreaks**, với giao diện 2 cột rõ ràng: bên trái chọn đơn vị nguồn & nhập số tiền, bên phải hiển thị đơn vị cần chuyển & kết quả quy đổi.

## Cách thêm API Key của bạn

Bạn có thể gắn API key theo **1 trong 2 cách**:

1. **Chỉnh trực tiếp trong mã nguồn (`config.js`):**
   Mở file `config.js` và thay dòng:
   ```js
   DEFAULT_API_KEY: 'YOUR_CURRENCYFREAKS_API_KEY',
   ```
   bằng API key lấy từ [currencyfreaks.com](https://currencyfreaks.com/).

2. **Nhập trực tiếp trên giao diện Extension:**
   Mở popup extension -> bấm biểu tượng bánh răng `⚙` (hoặc ô nhập key hiện sẵn nếu chưa có key) -> dán API key và bấm **Lưu**.

## Cài đặt lên Chrome / Edge

1. Mở `chrome://extensions` (hoặc `edge://extensions`).
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển).
3. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `e:\Project\exchange-money-extension`.
4. Ghim icon extension lên thanh công cụ để sử dụng.

## Cơ chế hoạt động với CurrencyFreaks API

- `GET /v2.0/supported-currencies` (không cần API key): lấy danh sách hơn 1.000 đơn vị tiền tệ và cache 7 ngày.
- `GET /v2.0/rates/latest?apikey=...`: lấy bảng tỷ giá chuẩn `base=USD` để **chạy được cả trên gói Free** (vì gói Free khóa `base=USD` và không mở endpoint `/convert/latest`), sau đó tính tỷ giá chéo cho mọi cặp tiền tệ.
- Tỷ giá được cache cục bộ `6 giờ` trong `chrome.storage.local` (có nút `↻` để làm mới ngay khi cần) nhằm tiết kiệm quota `1.000` request/tháng của gói Free.
