# Hướng dẫn học Data Engineering qua MerryMetrics

Tài liệu này giúp bạn hiểu rõ cách từng giai đoạn của dự án MerryMetrics hoạt động ngoài đời thực, từ lúc thu thập dữ liệu web cho tới khi hiển thị lên quả địa cầu 3D.

## 1. Luồng dữ liệu tổng quát (End-to-End Flow)

Mỗi thành phố đi qua 6 chặng rõ ràng:

1. **Extract (`pipeline/extract/`)**: Lấy danh sách thủ đô từ Wikipedia, định vị tọa độ qua Open-Meteo Geocoding API, tải thời tiết hiện tại + dự báo ngày 25/12 từ Forecast API, và dữ liệu lịch sử 2016–2025 từ ERA5 Archive API. Dữ liệu gốc (raw) luôn được lưu riêng ở `data/raw/`.
2. **Transform (`pipeline/transform/`)**: Chuẩn hóa tên, mã quốc gia, đơn vị đo (°C, cm, mm, km/h, %), chuyển thời gian tuyệt đối sang UTC, giữ nguyên giá trị `null` cho dữ liệu thiếu và tính các chỉ số đặc trưng (`feature_engineering.py`).
3. **Data Quality (`pipeline/quality/validate.py`)**: Chặn tọa độ sai, múi giờ không hợp lệ, độ ẩm ngoài 0–100%, lượng tuyết/mưa âm, `temp_min > temp_max`, khóa ngoại mồ côi (orphan FK) và cảnh báo dữ liệu cũ hơn 3 giờ.
4. **Load (`pipeline/load/load_duckdb.py`)**: Nạp dữ liệu sạch vào DuckDB (`database/merrymetrics.duckdb`) bên trong **transaction** bằng câu lệnh **upsert** (`INSERT ... ON CONFLICT DO UPDATE`), đảm bảo chạy lại nhiều lần không sinh dòng trùng.
5. **SQL Analytics (`sql/analytics.sql`)**: Tính toán toàn bộ 12 câu hỏi kinh doanh (top lạnh/nóng, tuyết rơi, xu hướng 2016–2025, so sánh châu lục, Việt Nam vs quốc tế, dự báo so với trung bình lịch sử).
6. **JSON Export (`pipeline/load/export_json.py`)**: Xuất 7 tệp JSON tĩnh nhỏ gọn (~334 KB) vào `frontend/public/data/` theo cơ chế **atomic staging** (ghi vào thư mục tạm, kiểm tra hợp lệ rồi mới thay thế tệp thật).

## 2. Những kỹ thuật Data Engineering cốt lõi cần nắm

### Web Scraping bền vững (`scrape_cities.py`)
- Không hardcode chỉ số bảng (`tables[0]`) mà dò theo tên cột đã chuẩn hóa (`City/Town`, `Country/Territory`).
- Xử lý ô gộp (`rowspan`, `colspan`) thành lưới hình chữ nhật đầy đủ.
- Gỡ chú thích trích dẫn (`[1]`, `sup.reference`) và văn bản trong ngoặc để so khớp tên thành phố chính xác.
- Gắn `User-Agent` rõ ràng theo chính sách bot của Wikimedia (nếu không sẽ nhận HTTP 403!).

### Giải quyết mơ hồ địa lý (`geocode.py`)
- Không bao giờ lấy mù quáng `results[0]`. Ví dụ với `"Hanoi"`, Open-Meteo trả về cả thủ đô (`PPLC`) lẫn quận Cầu Giấy (`PPLA2`).
- Dùng hàm chấm điểm (`score_geocoding_candidate`) kết hợp `country_code`, `feature_code`, `admin1`, khoảng cách tới tọa độ tham chiếu, dân số và tính hợp lệ của múi giờ IANA.
- Với trường hợp đặc thù như `"Quebec City"` (Open-Meteo chỉ nhận `"Québec"`), ta dùng từ điển `GEOCODING_OVERRIDES` có ghi chú lý do rõ ràng.

### Tại sao không được đổi tuyết thiếu (`NULL`) thành `0`?
- `snowfall_sum = 0.0` nghĩa là cảm biến/mô hình **ghi nhận ngày đó không có tuyết**.
- `snowfall_sum = NULL` nghĩa là **không có dữ liệu đo**.
- Nếu đổi `NULL` thành `0`, mẫu số tần suất tuyết rơi sẽ phình to giả tạo và kéo thấp tỷ lệ thực tế. Công thức đúng trong `sql/analytics.sql`:
  ```sql
  SUM(CASE WHEN snowfall_sum > 0 THEN 1 ELSE 0 END)::DOUBLE / NULLIF(COUNT(snowfall_sum), 0)
  ```
- Ngoài ra, tần suất có tuyết rơi trong ngày 25/12 **không phải** xác suất dự báo và **không đồng nghĩa** với tuyết đang phủ mặt đất (*White Christmas*).

### So sánh dữ liệu tương đương (Comparable Metrics)
- Không được lấy nhiệt độ tức thời lúc này trừ đi nhiệt độ trung bình cả ngày trong lịch sử!
- Dự báo bất thường (`anomaly_celsius`) được tính bằng `forecast_temp_mean` (trung bình ngày 25/12 dự báo) trừ đi `hist_mean_temp` (trung bình ngày 25/12 lịch sử).

### Timezone & Đếm ngược Giáng sinh (`frontend/src/utils/countdown.ts`)
- Mọi timestamp tuyệt đối lưu bằng UTC (`Z`).
- Tên múi giờ IANA (`Asia/Ho_Chi_Minh`, `Asia/Kathmandu`, `Pacific/Apia`) được giữ nguyên để Luxon tự xử lý giờ mùa hè (DST), múi giờ lẻ (+5:30, +5:45), đường đổi ngày quốc tế (+13 vs −10) và năm mới sau 25/12.

### Tự động hóa trên runner tạm thời (Ephemeral Runner)
- GitHub Actions xóa sạch máy ảo sau mỗi lần chạy, không giữ tệp DuckDB hay `data/raw/`.
- Module `pipeline/bootstrap.py` giải quyết vấn đề này bằng cách khởi tạo lại cache địa lý & lịch sử từ chính 7 tệp JSON đã được commit trong `frontend/public/data/`.

## 3. Lộ trình đọc mã nguồn gợi ý

1. `pipeline/utils/constants.py` — Danh sách thành phố, đơn vị, nguồn và overrides.
2. `pipeline/extract/scrape_cities.py` → `pipeline/extract/geocode.py`
3. `pipeline/utils/http.py` — Cơ chế retry, backoff và `Retry-After`.
4. `pipeline/transform/clean_weather.py` → `pipeline/quality/validate.py`
5. `sql/schema.sql` → `sql/analytics.sql` → `pipeline/load/load_duckdb.py` → `pipeline/load/export_json.py`
6. `frontend/src/utils/countdown.ts` → `frontend/src/services/dataService.ts` → `frontend/src/hooks/useGlobeMarkers.ts`
7. `.github/workflows/update-weather.yml`

## 4. Cách debug các lỗi phổ biến

- **Wikipedia HTTP 403:** Kiểm tra `User-Agent` trong `pipeline/utils/http.py` (không dùng `setdefault` vì `requests.Session` có header mặc định).
- **City bị loại lúc geocoding:** Chạy thử query trên `geocoding-api.open-meteo.com`, xem `feature_code` và `name` thật rồi bổ sung `GEOCODING_OVERRIDES`.
- **Pipeline từ chối xuất JSON (`city count dropped sharply`):** Đó là lớp bảo vệ dữ liệu tốt gần nhất — kiểm tra `data_quality_report.json` và log mạng trước khi ép ghi đè.
- **Lệch số liệu giữa DuckDB và UI:** Chạy `make validate && make load && make export`, sau đó hard-refresh trình duyệt.
