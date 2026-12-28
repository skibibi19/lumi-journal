# Lumi — Bug & Feature Backlog

> Ghi chú tích lũy lỗi và ý tưởng mới trong chu kỳ 7 ngày.
> Chỉ bắt đầu sửa & build lại `.ipa` mới khi bạn yêu cầu kích hoạt.

## Bugs cần sửa
- [x] **CaptureModal / AI nhận diện ảnh:** Reset tên món ăn cũ khi chụp/chọn ảnh mới và luôn cập nhật theo kết quả AI mới ở chế độ nhận diện hình ảnh.

## Tính năng / Cải tiến muốn thêm
- [x] **Auth:** Hiển thị thẻ xác nhận rõ ràng khi tạo tài khoản thành công (kèm email + hướng dẫn xác minh/đăng nhập).
- [x] **Macro / Calo:** Tự động chia mục tiêu **P / C / F** theo **phần trăm (%)** từ tổng calo hằng ngày + 4 preset nhanh.
- [x] **CH Play — Account Deletion:** Thêm nút **Xóa tài khoản & toàn bộ dữ liệu** trong Cài đặt + RPC bảo mật `public.delete_my_account()` trên Supabase.
- [x] **CH Play — Privacy Policy:** Tạo trang `public/privacy-policy.html` (song ngữ Việt + tóm tắt Anh).
- [x] **App Icon:** Thiết kế lại app icon 1024×1024 nghệ thuật nhiều màu sắc (Bauhaus × Teenage Engineering × Tokyo Risograph + film grain).
- [x] **Theme / Giao diện:** Thêm 5 giao diện UI tự chọn trực tiếp trong Cài đặt (`Field Instrument`, `Tokyo Risograph`, `OLED Night`, `Atelier Sage`, `Pure Minimal`).

## Lịch sử build
- `2026-12-28` — **v1.0.0** (Run #2, `4e2b5d1`) — `Lumi-unsigned.ipa` (14.4 MB) build thành công trên `macos-26` + Supabase `lumi-journal`.
- `2026-12-28` — **v1.1.0** (Run #3) — 5 giao diện UI, icon nghệ thuật mới, macro %, auth success UX, fix bug AI tên món cũ, xóa tài khoản + Privacy Policy (`Lumi-v1.1.0-unsigned.ipa`).
