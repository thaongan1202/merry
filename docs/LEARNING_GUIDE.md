# Học qua MerryMetrics

Hãy theo dõi một thành phố từ danh sách nguồn đến tệp JSON. Nếu hai nơi trùng tên, bạn sẽ cần mã định danh ổn định để nối dữ liệu thời tiết đúng địa điểm.

Trong pipeline, extract giữ phản hồi gốc trong data/raw. Transform chuẩn hóa đơn vị và thời gian vào data/processed. Quality kiểm tra khóa và giá trị. Load ghi dữ liệu hợp lệ vào DuckDB trong database. Tách các bước giúp bạn sửa lỗi đổi đơn vị và chạy lại trên tệp cũ mà không gọi lại API. Utils chứa đường dẫn và cấu hình ghi log dùng chung.

DuckDB cho phép luyện SQL trên một tệp cục bộ. Hãy thử ý tưởng trong notebooks rồi đưa truy vấn đã kiểm chứng vào sql. Sau này bạn sẽ xuất kết quả sang frontend/public/data. Trình duyệt đọc JSON tĩnh nên không cần máy chủ Python. Đổi lại, dữ liệu chỉ mới khi bạn xuất và triển khai lại.

Dùng docs để ghi quyết định, tests để kiểm chứng và .github để tự động kiểm tra. Trong frontend/src, pages ghép các components, services đọc JSON, types mô tả dữ liệu, hooks chia sẻ hành vi, constants lưu hằng số, utils chứa hàm hỗ trợ và styles chứa CSS. data/samples dành cho mẫu nhỏ có quyền chia sẻ.

## Mốc tự đánh giá

1. Tự lập bảng nguồn và đơn vị. Vì sao tuyết bằng 0 khác dữ liệu thiếu?
2. Tự viết scraper và chọn kết quả địa lý. Bạn phân biệt hai thành phố cùng tên thế nào?
3. Tự chuẩn hóa thời gian. Một quan sát ngày 24 theo UTC có thể thuộc ngày 25 tại địa phương không?
4. Tự nạp lại cùng tệp hai lần. Số dòng có thay đổi không?
5. Tự xuất JSON rồi kiểm tra giao diện khi thiếu một trường đo. Người xem có biết dữ liệu cập nhật lúc nào không?
