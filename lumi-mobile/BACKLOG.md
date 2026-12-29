# Lumi — Bug & Feature Backlog

> Ghi chú tích lũy lỗi và ý tưởng mới trong chu kỳ 7 ngày.
> Chỉ bắt đầu sửa & build lại `.ipa` mới khi bạn yêu cầu kích hoạt.
> Phiên bản kế tiếp dự kiến: **v2.0.0** (`Lumi-v2.0.0-unsigned.ipa`).

## Bugs cần sửa
- [x] **CaptureModal / AI nhận diện ảnh:** Reset tên món ăn cũ khi chụp/chọn ảnh mới và luôn cập nhật theo kết quả AI mới ở chế độ nhận diện hình ảnh.
- [x] **MomentsScreen / Instant Stack gesture:** Animation **vuốt ngang lúc xem ảnh bị dính với vuốt dọc xuống (ScrollView)** gây khựng — đã khóa `scrollEnabled={!stackDragging}` và ưu tiên capture gesture ngang (`onMoveShouldSetPanResponderCapture`).

## Tính năng / Cải tiến muốn thêm
- [x] **Auth:** Hiển thị thẻ xác nhận rõ ràng khi tạo tài khoản thành công (kèm email + hướng dẫn xác minh/đăng nhập).
- [x] **Macro / Calo:** Tự động chia mục tiêu **P / C / F** theo **phần trăm (%)** từ tổng calo hằng ngày + 4 preset nhanh.
- [x] **CH Play — Account Deletion:** Thêm nút **Xóa tài khoản & toàn bộ dữ liệu** trong Cài đặt + RPC bảo mật `public.delete_my_account()` trên Supabase.
- [x] **CH Play — Privacy Policy:** Tạo trang `public/privacy-policy.html` (song ngữ Việt + tóm tắt Anh).
- [x] **App Icon:** Thiết kế lại app icon 1024×1024 nghệ thuật nhiều màu sắc (Bauhaus × Teenage Engineering × Tokyo Risograph + film grain).
- [x] **Theme / Giao diện:** Thêm 5 giao diện UI tự chọn trực tiếp trong Cài đặt (`Field Instrument`, `Tokyo Risograph`, `OLED Night`, `Atelier Sage`, `Pure Minimal`).
- [x] **Progress / Thống kê:** Thêm màn hình thống kê **Calories, Protein, Macro (P/C/F)** theo 7/14/30 ngày và **mức độ kỷ luật** (streak, tỷ lệ ngày đạt mục tiêu). Bước chân (**Steps**) hỗ trợ nhập tay + `+1K` + AI đọc ảnh từ Garmin Connect.
- [x] **TDEE Calculator:** Thêm bộ tính **TDEE** chính xác dựa trên tham khảo 5 website uy tín (`tdeecalculator.net`, `calculator.net`, `calzen.ai`, `builtwithscience.com`, `macrofactorapp.com`):
  - Mặc định dùng công thức **Mifflin-St Jeor** (chưa cần % mỡ cơ thể).
  - Tự động chuyển sang **Katch-McArdle** khi người dùng nhập % mỡ cơ thể (LBM).
  - Hướng mở rộng tương lai: **Adaptive TDEE** tự điều chỉnh theo xu hướng cân nặng + lượng ăn thực tế trong 2–3 tuần.
- [x] **Workout / Log hoạt động tập luyện (Chốt Phương án B — Strava API):**
  - Tích hợp chung luồng **chụp hình / khoảnh khắc** (`CaptureModal`) giống món ăn (có ảnh, thẻ Instant, dòng thời gian).
  - Hỗ trợ các trường thông số riêng theo bộ môn: **Chạy bộ** & **Bơi** (`Thời gian`, `Cự ly`, `Pace`, `HR TB/Max`, `Calo đốt`), cùng Đạp xe/Gym/Khác + AI đọc ảnh Garmin/Strava.
  - **Cộng trực tiếp calo đốt được vào tổng calo mục tiêu trong ngày** (`Tổng mục tiêu = Base Goal + Active Burned`), đồng thời **tự động tính lại gram P / C / F** theo đúng `%` người dùng đã cấu hình.
  - **Đồng bộ tự động Garmin → Strava → Lumi** qua **Strava API (OAuth)** + **Supabase Edge Function** (`strava-sync`).

## Lịch sử build
- `2026-12-28` — **v1.0.0** (Run #2, `4e2b5d1`) — `Lumi-unsigned.ipa` (14.4 MB) build thành công trên `macos-26` + Supabase `lumi-journal`.
- `2026-12-28` — **v1.1.0** (Run #4, `6121b44`) — 5 giao diện UI, icon nghệ thuật mới, macro %, auth success UX, fix bug AI tên món cũ, xóa tài khoản + Privacy Policy (`Lumi-v1.1.0-unsigned-ipa`, 16.2 MB).
- `2026-12-28` — **v2.0.0** (Run #5, `0b2f5ff`) — Màn hình `STAT` Tiến độ/Thống kê, TDEE chuẩn (Mifflin-St Jeor + Katch-McArdle), Log tập luyện + tự cộng calo & tính lại macro %, Garmin → Strava sync (Edge Function `strava-sync`), AI đọc ảnh bước chân/buổi tập, fix bug gesture `MomentsScreen` (`Lumi-v2.0.0-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.0.1** (Run #6, `d46df45`) — Sửa toàn bộ 11 lỗi QA (dark mode `OLED Night` reactivity toàn app, `FloatingInstantStack` tự ẩn ở `STAT`/`CFG`, lưới 2 cột & thanh dọc `MomentsScreen`, filter `Tập`, nút `TẬP` 1 dòng, `CaptureModal` 430px web, `ÁP DỤNG & LƯU` TDEE, sync `stepsInput`, preload `Ionicons`) (`Lumi-v2.0.1-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.1.0** (Run #7, `dddd37b`) — Sửa triệt để UI ngày (`DISPLAY_BLACK`, `lineHeight > fontSize`, `AppState` tự lật ngày qua nửa đêm, `JRN` dải 7 ngày động, bấm tiêu đề nhảy về `HÔM NAY`), sửa lưu ảnh gây ô xám (persist URL `https://` vào `AsyncStorage`, copy vào `Documents/`, upload base64 + retry, `EntryVisual` fallback + spinner), thêm hệ thống **Backup DB & Hình ảnh theo từng tài khoản** (`account_backups` + bucket private `lumi-photos-backups` + Edge Function `account-backup` + UI khôi phục/xuất JSON + auto backup mỗi 24h), nới chiều cao `stackStage` ở `MomentsScreen` (`Lumi-v2.1.0-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.1.1** — Hotfix `FIELD LOG` bị kéo giãn dọc trên iOS (`thumb` đổi từ `height: '100%'` sang vuông cố định `72×72px`, `logRow` đổi sang `alignItems: 'center'`, `EntryVisual` `<Image>` dùng `position: 'absolute'`).
