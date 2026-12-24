# Giải thích dự án từ A đến Z (PROJECT_WALKTHROUGH_VI)

Tài liệu này đi theo một thành phố **có thật trong dữ liệu của MerryMetrics** — **Rovaniemi, Phần Lan (`fi_rovaniemi`)** — từ lúc chỉ là một dòng cấu hình cho đến khi hiện trên quả địa cầu 3D và biểu đồ phân tích.

## Bước 1: Định danh ổn định & Chọn lọc thành phố

Trong `pipeline/utils/constants.py`, Rovaniemi là một điểm đến Giáng sinh nổi tiếng (không phải thủ đô quốc gia nên được đánh dấu `source = "curated"` trong khi 37 thành phố khác như Hà Nội, Tokyo, London, Oslo khớp với bảng cào từ Wikipedia nên có `source = "wikipedia"`).

Hàm `make_city_id("FI", "Rovaniemi")` trong `pipeline/utils/ids.py` sinh khóa chính xác định:

```text
city_id = "fi_rovaniemi"
```

## Bước 2: Định vị tọa độ (Geocoding)

`pipeline/extract/geocode.py` gửi yêu cầu tới Open-Meteo Geocoding API và chấm điểm các kết quả trả về. Kết quả thật lưu trong `cities.json`:

```json
{
  "city_id": "fi_rovaniemi",
  "city": "Rovaniemi",
  "country": "Finland",
  "country_code": "FI",
  "continent": "Europe",
  "latitude": 66.499,
  "longitude": 25.6887,
  "elevation": 90.0,
  "timezone": "Europe/Helsinki",
  "population": 65670,
  "source": "curated",
  "geocoding_status": "verified"
}
```

## Bước 3: Thu thập thời tiết (Hiện tại, Lịch sử & Dự báo)

1. **Hiện tại (`fetch_current.py`)** — gọi theo lô 25 thành phố với `timezone=UTC`:
   - `observed_at`: `2026-12-23T17:15:00Z`
   - `temperature`: `-1.7°C` (cảm giác như `-6.2°C`)
   - `humidity`: `95.0%`, `wind_speed`: `14.0 km/h`, `snowfall`: `0.0 cm`, `weather_code`: `3` (*Overcast*)

2. **Lịch sử 25/12 (`fetch_historical.py`)** — gọi Archive API với `timezone=auto` cho 10 năm 2016–2025. Ví dụ ngày **25/12/2024**:
   - `temp_min`: `-5.0°C`, `temp_mean`: `-0.1°C`, `temp_max`: `3.8°C`
   - `snowfall_sum`: `1.12 cm`, `precipitation_sum`: `1.7 mm`, `weather_code`: `73` (*Moderate snowfall*)

3. **Dự báo 25/12/2026 (`fetch_forecast.py`)** — vì hôm nay là 24/12/2026 (nằm trong tầm 15 ngày tới):
   - `temp_min`: `-1.6°C`, `temp_mean`: `0.1°C`, `temp_max`: `1.6°C`
   - `snowfall_sum`: `0.35 cm`, `weather_code`: `71` (*Slight snowfall*)

## Bước 4: Làm sạch & Kiểm định chất lượng

- `clean_weather.py` chuyển mọi timestamp tuyệt đối về UTC, chuẩn hóa `-0.0` thành `0.0`, ánh xạ `weather_code = 73` → `"Moderate snowfall"`, giữ nguyên `null` nếu thiếu.
- `validate.py` kiểm tra tọa độ Rovaniemi (`66.499` trong `[-90, 90]`), múi giờ `Europe/Helsinki` hợp lệ, độ ẩm `95.0` trong `[0, 100]`, tuyết `>= 0`, `temp_min <= temp_max`, khóa ngoại tồn tại trong `dim_city`.
- Kết quả toàn tập dữ liệu: **689 dòng nhận vào, 689 hợp lệ, 0 bị loại, 0 cảnh báo**.

## Bước 5: Lưu trữ DuckDB & Phân tích SQL

Dữ liệu nạp vào 4 bảng chính (`dim_city`, `fact_weather`, `fact_christmas`, `fact_forecast`) bằng `INSERT ... ON CONFLICT DO UPDATE` trong transaction. Truy vấn trong `sql/analytics.sql` trả về thống kê thật của Rovaniemi:

- `years_observed`: `10` (2016–2025)
- `mean_christmas_temp`: **`-6.1°C`** (lạnh nhất `2017`, ấm nhất `2025`)
- `snow_days / valid_snow_years`: **`7 / 10` → tần suất tuyết rơi `70%`**
- `temp_trend_per_decade`: **`+7.224°C/thập kỷ`** (lưu ý: chỉ tính từ 10 ngày 25/12 nên biên độ dao động ngắn hạn rất lớn — không được kết luận là biến đổi khí hậu dài hạn!)
- Độ lệch dự báo 2026 so với trung bình lịch sử: `0.1 - (-6.1) = +6.2°C` (ấm hơn trung bình 2016–2025!).

## Bước 6: Xuất JSON tĩnh & Hiển thị trên React

- `export_json.py` ghi ra 7 tệp trong `frontend/public/data/` (tổng ~334 KB).
- Khi người dùng mở web, `dataService.ts` tải và kiểm tra kiểu dữ liệu 7 tệp JSON này.
- `useGlobeMarkers.ts` đổi `-1.7°C` thành màu xanh lạnh (`#38bdf8`) và đặt marker đúng vị trí `(66.499, 25.6887)` trên quả địa cầu 3D.
- `CityDetailsPanel.tsx` dùng `useClock` + `calculateChristmasCountdown("Europe/Helsinki")` để đếm ngược tới nửa đêm ngày 25/12 giờ Phần Lan mà **không làm rerender hay tạo lại quả địa cầu 3D**.

## Bài tập thực hành gợi ý

1. **Bài 1 (SQL):** Mở `database/merrymetrics.duckdb` bằng DuckDB CLI hoặc Python, viết truy vấn tìm 5 thành phố có chênh lệch biên độ nhiệt (`temp_max - temp_min`) lớn nhất ngày 25/12.
2. **Bài 2 (Python):** Thêm 1 thành phố mới (ví dụ `Da Nang` đã có sẵn — hãy thử thêm `Hue` hoặc `Warsaw`) vào `TARGET_CITIES` và chạy `make pipeline` để xem cache tránh gọi lại API cho 53 thành phố cũ như thế nào.
3. **Bài 3 (Testing):** Cố tình tạo 1 dòng dữ liệu có `humidity = 150` trong test fixture của `tests/test_transform_quality.py` và kiểm chứng validator đưa nó vào `rejected_rows.json`.
4. **Bài 4 (Frontend):** Đổi bảng màu nhiệt độ trong `frontend/src/constants/config.ts` mà không chạm vào bất kỳ file logic nào.
