# Hướng dẫn Frontend & Three.js 3D (FRONTEND_WALKTHROUGH_VI)

Tài liệu này giải thích rõ cách **Quả địa cầu Giáng sinh 3D ("A Christmas Written in Lights")** hoạt động bên trong `frontend/src/`.

## 1. Kiến trúc render 3D (`frontend/src/three/`)

Thay vì dùng ảnh phẳng hay video quay sẵn, MerryMetrics tự render quả địa cầu theo thời gian thực bằng **Three.js + GLSL Shaders** trực tiếp qua 1 vòng lặp `requestAnimationFrame` duy nhất:

1. **`geoMath.ts` — Ánh xạ tọa độ `(lat, lng) -> (x, y, z)`:**
   Mọi thành phố, đường bờ biển, biên giới, hạt đất liền, cột dữ liệu 3D và cung tròn đều dùng chung công thức cầu tay phải:
   ```ts
   phi = (90 - lat) * π/180
   theta = (lng + 180) * π/180
   x = -r * sin(phi) * cos(theta)
   y =  r * cos(phi)
   z =  r * sin(phi) * sin(theta)
   ```
   Fragment shader của bề mặt Trái Đất dùng **đúng hàm nghịch đảo** (`lat = asin(n.y)`, `lng = atan(-n.z, n.x)`) nên **không bao giờ bị lệch đường nối hay trượt tọa độ**.

2. **`earthAssets.ts` — Tạo dữ liệu địa lý từ Natural Earth:**
   - Đọc `world-atlas/countries-110m.json` (~105 KB, Public Domain).
   - Vẽ mặt nạ lục địa 2D (`1024×512`) lên offscreen canvas để shader biết đâu là đất liền, đâu là đại dương.
   - Tách riêng **đường bờ biển** (`a === b`) và **biên giới nội địa** (`a !== b`) bằng `topojson-client`.
   - Rải **20,000 → 85,000 hạt sáng đất liền** bằng công thức lấy mẫu cầu đều (`lat = asin(2u - 1)`), tránh dồn cục ở hai cực Bắc/Nam, cộng thêm lớp hạt viền bờ biển màu ruby và vàng champagne.
   - Tạo lớp vỏ điểm **Fibonacci sphere** ở bán kính `R = 1.032` lấy cảm hứng trực tiếp từ video tham chiếu.

3. **`shaders.ts` — Tạo ánh sáng & khí quyển bằng GLSL:**
   - **Bề mặt Trái Đất:** Đại dương đỏ rượu đen (`#14060D`), lục địa ánh burgundy (`#510B1C`), lưới kinh/vĩ tuyến khắc chìm tinh tế, ánh sáng chéo nhẹ và viền sáng Fresnel.
   - **Hạt đất liền:** Mỗi hạt là một điểm bokeh mềm có pha nhấp nháy độc lập (`aPhase`) và độ mờ dần ở đường chân trời.
   - **Vỏ điểm khí quyển & Fresnel Halo:** Tận dụng góc nhìn `dot(N, V)` để làm sáng rực viền tròn ngoài quả địa cầu và tan dần hoàn toàn về `0.0` trước khi chạm cạnh khối cầu ngoài — không lộ viền cứng.
   - **Cung tròn Compare:** Dùng `buildGreatCircleArcPoints` (slerp) để cung không xuyên qua lòng đất, kèm xung sáng vàng champagne chạy dọc tuyến đường.

4. **`ChristmasEarthEngine.ts` — Điều phối Camera, Marker & Hiệu ứng:**
   - **Camera:** Damping mượt, zoom giới hạn an toàn, tự động co giãn theo tỷ lệ màn hình dọc (mobile portrait không bị cắt Trái Đất), bay tới thành phố theo **đường cong quaternion slerp ngắn nhất**, người dùng kéo chuột sẽ hủy ngay animation bay.
   - **Marker:** Dùng `THREE.Sprite` với texture ánh sáng radial gaussian mịn màng (không dùng vòng donut dày) kèm lưới raycast ẩn giúp dễ hover/click/tap, ẩn tự động các thành phố ở mặt sau Trái Đất (`dot(normal, camDir) < -0.02`).
   - **Cột 3D vùng (`InstancedMesh`):** Khi bật trong Settings, chỉ tốn **1 draw call** duy nhất để dựng cột dữ liệu thật (nhiệt độ hiện tại, trung bình lịch sử, tần suất tuyết, độ lệch dự báo).
   - **Chào đón nửa đêm Giáng sinh (`celebration.ts`):** Phát hiện chính xác thời điểm địa phương bước sang `00:00` ngày 25/12, gom nhóm các thành phố cùng múi giờ, bật vòng sóng vàng và cụm hạt bùng nổ nhỏ, lưu `seenKeys` để không lặp thông báo.

## 2. Cách dữ liệu thật chảy lên quả địa cầu

`dataService.ts` tải 7 tệp JSON tĩnh từ `/data/` → `App.tsx` ánh xạ `current_weather`, `historical_weather` (khi ở Time Machine), `forecast_vs_baseline` (khi bật cột anomaly) thành mảng `EngineCityMarker[]` → gọi `engine.setMarkers(...)` **mà không tạo lại WebGL context**. Đồng hồ đếm ngược (`useClock`) nằm cô lập trong `CityDetailsPanel` và `ComparePage` nên không bao giờ làm giật quả địa cầu.

## 3. Tùy biến nhanh

- Đổi màu, mật độ hạt, độ sáng halo, tốc độ quay, tuyết mặc định: chỉnh [visualConfig.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/config/visualConfig.ts).
- Đổi token màu/font CSS: chỉnh [theme.css](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/styles/theme.css).
- Bật/tắt tuyết, nhạc nền Web Audio, tuyến đường Santa trang trí, cột 3D, xem thử hiệu ứng *"Preview Christmas Magic"*: mở nút **Settings** góc trên bên phải.

## 4. Cách debug WebGL thường gặp

- **Không thấy quả địa cầu:** Kiểm tra Console xem có thông báo fallback WebGL không (hoặc mở Settings → chuyển Quality xuống `low`).
- **Tối màu / quá sáng viền đỏ:** Chỉnh `GLOBE_VISUAL.atmosphereIntensity` trong `visualConfig.ts` và `clamp(glow, ...)` trong `ATMOSPHERE_FRAGMENT` (`shaders.ts`).
- **Hiệu năng thấp trên máy yếu:** Chọn Quality `low` (20,000 hạt đất liền, `maxDpr = 1.25`) và tắt tuyết (`off`).
- **Rò rỉ bộ nhớ GPU khi đổi component:** Mọi `BufferGeometry`, `Material`, `CanvasTexture`, `ResizeObserver` và event listener đều được giải phóng trong `ChristmasEarthEngine.dispose()`.
