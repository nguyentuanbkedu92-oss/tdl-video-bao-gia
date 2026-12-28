# TDL Video Báo Giá — hệ tự chạy, không phụ thuộc Muse

Dựng video báo giá theo danh mục (bảng giá chữ lớn + giọng đọc tóm tắt, không cần ảnh sản phẩm) trên GitHub Actions. Chi phí 0đ: repo public, máy GitHub tiêu chuẩn miễn phí, giọng đọc edge-tts Hoài My/Nam Minh như hệ làm video ảnh, hỏng thì tự chuyển Piper tiếng Việt chạy ngay trên máy GitHub.

## Tuấn tự chạy thử

1. Mở tab **Actions** của repo này.
2. Chọn **Dung video bao gia** → **Run workflow** → để nguyên file dữ liệu mặc định → bấm **Run workflow**.
3. Chờ khoảng 2–4 phút, mở lượt chạy vừa xong, tải gói **video-bao-gia** ở mục Artifacts: gồm `video-bao-gia.mp4`, `thumbnail.png`, `mo-ta.txt` (tiêu đề + mô tả YouTube).

Lịch tự động đã cài: **08:00 ngày 1 hằng tháng** tự dựng lại video từ file dữ liệu mặc định.

## Đổi danh mục / cập nhật giá

Mỗi video là một file JSON trong thư mục `data/`: danh mục, tháng, ngày lấy giá, nguồn giá web, các dòng `cong_suat`/`ma`/`gia` (chỉ giá bán công khai, tuyệt đối không đưa giá nhập, tên/mã nhà cung cấp hay chiết khấu nhà cung cấp vào đây) và `giong_doc` gồm 4 đoạn: mở đầu, trang giá 1, trang giá 2, chốt Zalo. Mã nào web để "Liên hệ báo giá" thì bỏ khỏi bảng hoặc ghi giá là "Liên hệ báo giá", không bịa số.

## Hàng đợi Sheet + nút bấm TDL App

- TDL App (tdl-app.pages.dev) module **Làm video → Video báo giá**: chọn danh mục/tháng, xem trước/sửa bảng giá, bấm **Tạo video báo giá**. Job vào hàng đợi `/bao-gia-api` (PIN vỏ app), chống trùng danh mục-tháng.
- Workflow này tự lấy job chờ mỗi 15 phút (`queue_runner.py`, xác thực OIDC GitHub, không secret), dựng video, ghi trạng thái Chờ dựng/Đang dựng/Xong/Lỗi + link lượt chạy về hàng đợi; trạng thái hiện ngay trong app.
- Sheet sổ ghi **TDL_VIDEO_BAO_GIA**: https://docs.google.com/spreadsheets/d/1bmbS_uBoVXVGCXJy8ZtE6W-MhZbU871KY-qd9YLpFvI/edit — Apps Script trong `apps-script/Code.gs` đồng bộ hàng đợi về Sheet mỗi 5 phút sau khi cài một lần (Extensions → Apps Script → dán code → chạy `caiDongBo` → cấp quyền).
- Video xong tải ở Artifacts `video-bao-gia` của lượt chạy. Chưa tự đăng YouTube.

## Lưu Google Drive + tiêu đề phủ mã

Video dựng xong lưu R2 của TDL App (link xem ngay trong app). **Không cần `OAUTH_CLIENT_ID`/`OAUTH_CLIENT_SECRET`/`OAUTH_REFRESH_TOKEN` nữa:** Apps Script trong Sheet TDL_VIDEO_BAO_GIA chạy bằng quyền Google của Tuấn, mỗi 5 phút tự tải MP4 + thumbnail + mo-ta.txt từ R2 về lưu Drive `Video đầu ra/Video Báo Giá/<năm-tháng>/<danh mục>/`, ghi tab VIDEO_DA_DUNG chống trùng và nạp NGUON_DAI theo LoaiDen để hệ YouTube tự phân bổ kênh. Artifacts chỉ là bản phụ.

Tiêu đề YouTube tự sinh `Báo giá <danh mục> tháng <m>/<năm> | <mã trọng tâm>` tối đa 100 ký tự, Tuấn sửa tay trong app. Mô tả + bình luận ghim trong mo-ta.txt liệt kê đủ toàn bộ mã kèm công suất và giá.

## Tuấn tự làm hằng tháng, không phụ thuộc Muse

1. Mở TDL App → Làm video → Video báo giá → xem **Kế hoạch tháng**, bấm **Tạo phần tiếp theo** của danh mục đến hạn (hệ tự lấy mã chưa chạy, không lặp mã tháng trước).
2. Chọn lựa chọn nguồn giá (mặc định Bảng giá trước, thiếu lấy website), xem trước bảng giá, sửa giá/ảnh/tiêu đề nếu cần.
3. Bấm **Tạo video báo giá**, chờ trạng thái Xong + link Drive ngay dưới nút, mở video kiểm tra.
4. Kiểm Sheet tab `VIDEO_DA_DUNG`: video mới có dòng Cho_dang + LoaiDen + kênh đích; phân bổ kênh theo LoaiDen như hệ video ảnh. Muốn đăng ngay hôm nay: đưa dòng vào đầu hàng Cho_dang của tab `Kenh_X_Dai` đúng kênh và ghi `NGUON_DAI` Done + kênh nhận để chống trùng ID Drive.
5. Cài một lần duy nhất: Apps Script trong Sheet TDL_VIDEO_BAO_GIA (Extensions → Apps Script → dán toàn bộ `apps-script/Code.gs` → chạy `caiDongBo` → cấp quyền). Không cần lấy/dán OAuth secret nào. Chưa cài bước này thì video vẫn dựng + xem được trong app, nhưng chưa tự lưu Drive/ghi kho/nạp kênh.

## Bền, 0 phí dung lượng

GitHub Actions dựng miễn phí, Drive của Tuấn giữ bản chính, YouTube đăng thật, Sheet giữ kế hoạch/kho. R2 Cloudflare chỉ chứa tạm video chờ Apps Script lưu Drive; lưu Drive + ghi kho thành công, Apps Script xác nhận bằng Google ID token chủ tài khoản (`confirm-drive-saved`) và app tự xóa bản tạm R2. Chưa có link Drive thật hoặc xác thực không đúng thì tuyệt đối không xóa R2.
