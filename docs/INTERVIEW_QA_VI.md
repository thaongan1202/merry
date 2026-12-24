# Bộ câu hỏi phỏng vấn kỹ thuật (INTERVIEW_QA_VI)

Dưới đây là 22 câu hỏi thực tế xoay quanh chính kiến trúc và mã nguồn của dự án MerryMetrics.

### 1. Vì sao bạn chọn DuckDB + JSON tĩnh thay vì PostgreSQL + FastAPI?
Dự án phục vụ khoảng ~53 thành phố với tần suất cập nhật theo giờ và ngân sách 0 đồng. DuckDB chạy nhúng ngay trên tệp cục bộ giúp luyện SQL phân tích (OLAP, window functions, CTE) mạnh mẽ mà không tốn chi phí server. Xuất JSON tĩnh (~334 KB) giúp frontend triển khai trên Vercel CDN nhanh, không cần Python runtime hay bảo trì backend.

### 2. Nếu mở rộng lên 10.000 thành phố và dữ liệu từng giờ nhiều năm, kiến trúc sẽ đổi thế nào?
JSON tĩnh sẽ không còn phù hợp. Lúc đó cần tách theo năm/khu vực hoặc chuyển sang Object Storage (Parquet trên S3/R2) kèm API truy vấn (DuckDB HTTPFS / ClickHouse / Postgres + PostGIS) và phân vùng (partitioning) theo `year`/`country_code`.

### 3. Bạn đảm bảo Web Scraper không vỡ khi Wikipedia thay đổi cấu trúc HTML bằng cách nào?
Không dùng index cố định (`tables[0]`). Scraper dò bảng dựa trên tên cột chuẩn hóa (`city`/`capital`, `country`/`territory`), tự mở rộng `rowspan`/`colspan` thành lưới chữ nhật, xóa thẻ trích dẫn (`sup.reference`) và xử lý chuỗi trong ngoặc.

### 4. Vì sao lúc đầu Wikipedia trả HTTP 403 dù trình duyệt vẫn vào bình thường?
Wikimedia yêu cầu header `User-Agent` mô tả ứng dụng rõ ràng. Trong `HttpClient`, ban đầu mình dùng `session.headers.setdefault("User-Agent", ...)`, nhưng `requests.Session` đã gán sẵn `python-requests/2.x` nên `setdefault` không ghi đè. Sau khi gán trực tiếp, request trả HTTP 200.

### 5. Bạn xử lý tình huống hai địa danh trùng tên khi Geocoding ra sao?
Không bao giờ lấy `results[0]`. Ví dụ `"Hanoi"` trả về cả thủ đô (`PPLC`) lẫn quận Cầu Giấy (`PPLA2`). Mình viết hàm chấm điểm theo `country_code`, `feature_code`, `admin1`, khoảng cách Haversine tới tọa độ tham chiếu, dân số và múi giờ IANA, cộng thêm bảng `GEOCODING_OVERRIDES` (ví dụ `"Quebec City"` phải truy vấn `"Québec"`).

### 6. Vì sao phải lưu `data/raw/` tách biệt khỏi `data/processed/`?
Để có khả năng **replayability**: nếu phát hiện lỗi đổi đơn vị hoặc parse sai trường nào đó, mình chỉ cần sửa `transform/` rồi chạy lại trên snapshot gốc trong `data/raw/` mà không phải gọi lại API bên ngoài hay chịu giới hạn rate limit.

### 7. Pipeline của bạn đảm bảo tính idempotent (chạy lại không trùng lặp) như thế nào?
Mỗi bảng có khóa chính rõ ràng (`city_id`, `(city_id, observed_at)`, `(city_id, christmas_date)`, `(city_id, forecast_date)`). Bước load chạy trong `BEGIN TRANSACTION ... COMMIT` với `INSERT ... ON CONFLICT DO UPDATE`, nên nạp cùng một tệp 2 lần cho ra số dòng y hệt nhau.

### 8. Cơ chế chịu lỗi khi API bên ngoài bị timeout hoặc trả HTTP 429 là gì?
`HttpClient` giới hạn tốc độ bằng `min_interval`, tự retry tối đa 3 lần với exponential backoff khi gặp timeout, connection error, 429 hoặc 5xx, ưu tiên tuân theo header `Retry-After`, và **giữ nguyên tệp cache/raw hợp lệ cũ** nếu toàn bộ batch thất bại.

### 9. Bạn tối ưu số lượng HTTP request tới Open-Meteo như thế nào?
Dùng batch coordinates (25 thành phố/request). Nhờ vậy 53 thành phố chỉ tốn 3 request cho thời tiết hiện tại + 3 request cho dự báo = 6 request mỗi giờ (~144 request/ngày = **1,44%** hạn mức 10.000/ngày miễn phí).

### 10. GitHub Actions runner bị xóa sau mỗi lần chạy — làm sao cập nhật tăng dần mà không mất lịch sử?
Vì `database/*.duckdb` và `data/raw/` nằm trong `.gitignore`, mình viết `pipeline/bootstrap.py` để khôi phục cache geocoding và 530 dòng lịch sử từ chính `frontend/public/data/*.json` đã version trên Git. GitHub Actions cache chỉ là phần tăng tốc phụ, không phải nguồn bền vững duy nhất.

### 11. Bạn tránh xuất dữ liệu hỏng hoặc sụt giảm độ bao phủ (coverage drop) như thế nào?
`export_json.py` thực hiện 3 lớp bảo vệ: (1) validate `allow_nan=False` và kiểm tra file khác rỗng trong thư mục staging tạm; (2) so sánh số thành phố và số dòng lịch sử với `metadata.json` cũ — từ chối publish nếu giảm bất thường (>20% thành phố hoặc >10% lịch sử); (3) thay thế tệp bằng `os.replace` (atomic).

### 12. Vì sao không được chuyển giá trị thiếu (`NULL`) của lượng tuyết sang `0`?
`0` là kết quả đo được (*không có tuyết rơi*), còn `NULL` là *không có dữ liệu*. Biến `NULL` thành `0` sẽ làm mẫu số bị phồng lên và kéo thấp tần suất tuyết rơi thực tế.

### 13. Vì sao tần suất tuyết rơi ngày 25/12 không phải là xác suất "White Christmas"?
Hai lý do: (1) tần suất lịch sử trên mẫu 10 năm (`2016–2025`) không phải mô hình xác suất dự báo khí tượng; (2) `snowfall_sum` chỉ đo lượng tuyết *rơi mới trong ngày 25/12*, không đo tuyết đã đọng sẵn trên mặt đất (*snow depth / snow cover*).

### 14. Có lỗi thống kê nào khi tính độ lệch dự báo so với lịch sử?
Không được lấy nhiệt độ tức thời lúc này (`current.temperature`) trừ cho nhiệt độ trung bình cả ngày trong lịch sử. Dự báo bất thường trong `sql/analytics.sql` so sánh hai đại lượng cùng cấp độ: **nhiệt độ trung bình ngày dự báo 25/12** trừ **trung bình nhiệt độ trung bình ngày 25/12 (2016–2025)**.

### 15. Bạn tránh sai lệch ngày lịch sử giữa các múi giờ (ví dụ 24/12 UTC nhưng 25/12 ở Tokyo/Sydney) thế nào?
Khi gọi Open-Meteo Archive và Forecast cho dữ liệu `daily`, mình truyền `timezone=auto` để API gom theo ngày lịch địa phương của từng thành phố (00:00–23:59 tại múi giờ đó). Ngược lại, dữ liệu tức thời `current` được yêu cầu với `timezone=UTC` để lưu timestamp tuyệt đối không mơ hồ.

### 16. Tại sao lại nói `temp_trend_per_decade = +7.2°C` ở Rovaniemi không đủ để kết luận biến đổi khí hậu?
Vì chúng ta chỉ lấy 10 điểm dữ liệu rời rạc (10 ngày 25/12 từ 2016 đến 2025). Thời tiết từng ngày đơn lẻ có phương sai rất lớn, nên đường hồi quy OLS chỉ phản ánh biến động mẫu nhỏ chứ không phải xu hướng khí hậu 30 năm trở lên.

### 17. Bạn xử lý vấn đề đếm ngược Giáng sinh ở các múi giờ đặc biệt ra sao?
Dùng Luxon cùng tên múi giờ IANA chuẩn (ví dụ `Pacific/Apia` UTC+13, `Pacific/Honolulu` UTC-10, `Asia/Kolkata` UTC+5:30, `Asia/Kathmandu` UTC+5:45). Ngày 25/12 địa phương hiển thị trạng thái đang đón Giáng sinh; từ 00:00 ngày 26/12 tự động chuyển sang đếm ngược năm sau, không hardcode năm 2026.

### 18. Làm sao ngăn quả địa cầu 3D bị giật hoặc tạo lại mỗi giây khi đồng hồ đếm ngược chạy?
Tách hook `useClock(1000)` xuống riêng `CityDetailsPanel` (chỉ rerender component thẻ thông tin). `EarthGlobe` nhận `markers` đã `useMemo` và chỉ gọi `pointOfView` khi `focusTarget` thay đổi (người dùng tìm kiếm hoặc click chọn thành phố), nên khi Time Machine đổi năm cũng không mất góc camera.

### 19. Bạn giảm kích thước tải ban đầu của frontend như thế nào?
Dùng `React.lazy` + `Suspense` cho `react-globe.gl`, `TimeMachinePage` và `AnalyticsPage`. Nhờ vậy gói khởi đầu chỉ ~106 KB gzip, còn `react-globe.gl` (~560 KB gzip) và Recharts (~121 KB gzip) tải theo nhu cầu.

### 20. Hạn chế của gói Vercel Hobby với GitHub Actions là gì và hướng khắc phục miễn phí?
Với private repo trên Vercel Hobby, commit do `github-actions[bot]` tạo ra có thể bị chặn deploy vì khác tác giả sở hữu tài khoản Hobby. Hai cách khắc phục 0 đồng: dùng **Vercel CLI** với `VERCEL_TOKEN` trong GitHub Actions hoặc gọi **Vercel Deploy Hook** sau bước `git push`.

### 21. Làm sao tách biệt logic nghiệp vụ và giao diện để sau này redesign không phải viết lại ETL hay React logic?
Toàn bộ token thiết kế nằm trong `frontend/src/styles/theme.css`, cấu hình texture/màu marker nằm ở `frontend/src/constants/config.ts`. Hợp đồng dữ liệu (`types/index.ts`), loader (`services/dataService.ts`), countdown (`utils/countdown.ts`) và hooks không chứa code giao diện nào.

### 22. Trong tương lai bạn sẽ ưu tiên cải tiến nào đầu tiên để tăng giá trị portfolio?
(1) Bổ sung biến `snow_depth` (tuyết phủ mặt đất) để phân biệt tuyết rơi với White Christmas thật; (2) thêm Playwright E2E CI test trên headless Chromium; (3) hoàn thiện giao diện Giáng sinh chính thức dựa trên design system đã chuẩn bị sẵn; (4) bổ sung biểu đồ anomaly dài hạn (30 năm ERA5) cho một số thành phố tiêu biểu.
