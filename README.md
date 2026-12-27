# TDL Video Báo Giá — hệ tự chạy, không phụ thuộc Muse

Dựng video báo giá theo danh mục (bảng giá chữ lớn + giọng đọc tóm tắt, không cần ảnh sản phẩm) trên GitHub Actions. Chi phí 0đ: repo public, máy GitHub tiêu chuẩn miễn phí, giọng đọc edge-tts Hoài My/Nam Minh như hệ làm video ảnh, hỏng thì tự chuyển Piper tiếng Việt chạy ngay trên máy GitHub.

## Tuấn tự chạy thử

1. Mở tab **Actions** của repo này.
2. Chọn **Dung video bao gia** → **Run workflow** → để nguyên file dữ liệu mặc định → bấm **Run workflow**.
3. Chờ khoảng 2–4 phút, mở lượt chạy vừa xong, tải gói **video-bao-gia** ở mục Artifacts: gồm `video-bao-gia.mp4`, `thumbnail.png`, `mo-ta.txt` (tiêu đề + mô tả YouTube).

Lịch tự động đã cài: **08:00 ngày 1 hằng tháng** tự dựng lại video từ file dữ liệu mặc định.

## Đổi danh mục / cập nhật giá

Mỗi video là một file JSON trong thư mục `data/`: danh mục, tháng, ngày lấy giá, nguồn giá web, các dòng `cong_suat`/`ma`/`gia` (chỉ giá bán công khai, tuyệt đối không đưa giá nhập, tên/mã nhà cung cấp hay chiết khấu nhà cung cấp vào đây) và `giong_doc` gồm 4 đoạn: mở đầu, trang giá 1, trang giá 2, chốt Zalo. Mã nào web để "Liên hệ báo giá" thì bỏ khỏi bảng hoặc ghi giá là "Liên hệ báo giá", không bịa số.

## Bước nối tiếp theo

Nối Sheet hàng đợi + nút bấm trong TDL App (module Làm video, mục Video báo giá): Tuấn chọn danh mục/tháng, xem trước bảng giá, bấm Tạo video là Apps Script gửi sự kiện `new-bao-gia` cho workflow này, video xong nạp vào hàng đợi YouTube kênh sẵn có. Code dựng video giữ nguyên, không phụ thuộc Muse.
