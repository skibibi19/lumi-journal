# Vault (trước đây: Lumi) — Bug & Feature Backlog

> Ghi chú tích lũy lỗi và ý tưởng mới trong chu kỳ 7 ngày.
> Chỉ bắt đầu sửa & build lại `.ipa` mới khi bạn yêu cầu kích hoạt.
> Phiên bản hiện tại: **v2.3.1** (`Vault-v2.3.1-unsigned.ipa`, `buildNumber: 9`).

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
- [x] **Nhật ký tập tạ (Strength Log) + Lịch tập nhắc nhở theo ngày (v2.2.0):**
  - Tích hợp trong tab **`JRN` (Nhật ký)** với **2 chế độ chuyển nhanh**: `VIẾT` (nhật ký cảm nhận) | `TẬP TẠ` (log có cấu trúc `bài tập → Sets × Reps × Kg × RPE?`), **không** ghi tạ tự do vào text thường để về sau vẽ được biểu đồ tiến bộ **Volume / 1RM / PR**.
  - **AI bóc tách nhanh từ văn bản / giọng nói (đã chốt làm cả 2):** nhập 1 dòng tự nhiên / Dictation bàn phím iOS **VÀ** nút micro **`REC VOICE`** (`expo-audio` + quyền `NSMicrophoneUsageDescription`) gửi thẳng audio `.m4a` lên **Gemini Flash** để nghe chuẩn cả Anh + Việt/thuật ngữ gym → tự chuyển thành bảng sets/reps/kg có cấu trúc, ước lượng calo đốt, tổng Volume & phát hiện PR mới.
  - Tự động **gợi ý mức tạ/reps buổi trước** cho từng bài (hỗ trợ *progressive overload*) và **đồng bộ 2 chiều** với buổi tập `GYM` trong `FIELD LOG` & `STAT`.
  - **Chuẩn hóa tên bài tập bằng AI (`Exercise Catalog` + `Alias Matching`):**
    - Có thư viện bài tập chuẩn (`id`, `canonicalName` EN/VI, `muscleGroup`, `equipment`, `aliases[]`) lưu riêng theo user (kèm bộ ~60–80 bài gym phổ biến mặc định).
    - Khi user nhập/nói giáo án hay tên bài mơ hồ (VD: *"đẩy ngực ngang"*, *"bench"*, *"incline db"*): khớp `aliases[]` trước (tức thì, không tốn API) → nếu chưa chắc chắn, **Gemini AI đề xuất 2–3 lựa chọn chuẩn** (+ nút `Tạo bài mới`) để user **Confirm 1 chạm**.
    - Ngay sau khi Confirm, biệt danh vừa dùng được **tự học vào `aliases[]`** để lần sau tự nhận diện chính xác luôn, đảm bảo biểu đồ **Volume / 1RM / PR** không bao giờ bị tách bài trùng.
  - **Lịch tập tuần (`Weekly Split` T2–CN):** tạo nhanh giáo án bằng AI hoặc chọn tay từ `Exercise Catalog` (VD: `Push`, `Pull`, `Legs`, `Chạy bộ`, `Bơi`, `Nghỉ`), hiển thị **banner nhắc lịch tập hôm nay** ở đầu `LOG` & `JRN` (chạm vào mở đúng template bài tập của hôm đó).
  - Cân nhắc thêm **Local Notification** hẹn giờ nhắc tập trên máy (`expo-notifications`, không cần push server trả phí); giữ banner trong app làm mặc định ổn định nhất khi sideload qua `iloader`.
- [x] **Edit Entry (`FIELD LOG`):** Chạm trực tiếp vào bất kỳ dòng món ăn / buổi tập / khoảnh khắc nào để mở lại `CaptureModal` sửa nhanh (tên, định lượng, calo, ảnh, ghi chú) thay vì phải xóa ghi lại.
- [x] **Gym Instrument — `Rest Timer` + `1RM / NEW PR!`:**
  - Đồng hồ nghỉ giữa hiệp OLED mini (`60s / 90s / 120s`) tự chạy khi tích xong 1 set, kèm rung `haptic` khi hết giờ.
  - Tính **Volume** buổi tập & ước tính **`1RM` (Epley)** cho từng bài chuẩn trong `Exercise Catalog`; tự gắn nhãn `[NEW PR!]` khi phá kỷ lục.
- [x] **Weight Trend & `Adaptive TDEE` (`STAT`):** Thêm ô nhập cân nặng buổi sáng (`kg`) + biểu đồ trung bình trượt 7 ngày, tự động đối chiếu lượng ăn thực tế để hiệu chỉnh **Adaptive TDEE**.
- [x] **Cloud Sync Status Dot (Top Bar):** Hiển thị chấm trạng thái nhỏ trên thanh trên cùng (`All synced` vs số ảnh đang chờ upload lên Cloud).
- [x] **Cloud Backup `Auto-Prune`:** Tự động giữ tối đa **`7` bản backup gần nhất** mỗi tài khoản (xóa cả file ảnh backup cũ trong `lumi-photos-backups`) để tránh đầy dung lượng free Supabase.
- [x] **AI Weekly Coach (`STAT` / `AI`):** Tổng kết nhanh theo tuần (*calo TB, đạm TB, tổng km chạy/bơi, số PR tạ, mức độ kỷ luật và 1–2 gợi ý điều chỉnh tuần tới*).
- [x] **Strength Log — Bài tập Cardio dùng thông số riêng (không dùng Sets/Reps/Kg) (v2.3.1 hotfix):**
  - Mọi bài có `muscleGroup === 'cardio'` (mặc định: `Chạy bộ / Treadmill`, `Bơi lội`, `Đạp xe`, hoặc bài Cardio tự tạo) hiển thị lưới nhập thông số riêng: **Thời gian (phút)**, **Cự ly (km)**, **Pace** (gợi ý theo môn `/km`, `/100m`, `km/h`), **HR TB (bpm)**, **Calo đốt (kcal, tự ước tính khi bỏ trống)** và nút **Đánh dấu xong** — ẩn toàn bộ `SET / KG / REPS / RPE / Vol / 1RM / NEW PR!`.
  - Hỗ trợ **AI Text & Voice parser** nhận diện trực tiếp bài cardio (vd: *"chạy bộ 30 phút 5km pace 5:30"*, *"bơi 1000m 25 phút"*), loại cardio khỏi `totalVolume` / `PR`, cộng đúng calo cardio vào tổng buổi tập và đồng bộ `FIELD LOG` (chế độ thuần cardio tự gắn `RUN/SWIM/RIDE` + cự ly/pace/HR).
  - Tương thích ngược hoàn toàn với dữ liệu `strength_sessions` JSONB cũ (không cần migration DB).
- [x] **Multi-Architecture UI Engine (CHỐT 7 GIAO DIỆN `#1`–`#7` + Detailing `Soft Rounded × Liquid Glass`):**
  - **Bỏ `#8 Night Cockpit`, `#9 Mosaic Grid`, `#10 Thermal Map`.**
  - **Ngôn ngữ hoàn thiện chung cho cả 7:** bo tròn mềm mại (`16–28px` squircle), hiệu ứng **Liquid Glass** (kính mờ `expo-blur` + viền phản quang specular `rgba(255,255,255,0.45)` + bóng đổ mềm đa tầng + nội quang/refraction tinh tế + chuyển động đàn hồi mượt), **giữ nguyên bản sắc bố cục riêng của từng kiểu**:
  - **#1 `Field Instrument`:** OLED LED VU-meter bo mềm, phím cơ nổi 3D kính/anodized bóng nhẹ, dock kính tối.
  - **#2 `Kinfolk Ledger`:** nền giấy kem trắng, thanh kẻ ngang mảnh, typography editorial serif + dải thẻ kính trong suốt mờ cực dịu, nav gạch chân mềm.
  - **#3 `Apple Glass`:** `Activity Rings` đồng tâm phát sáng nhẹ, thẻ bo `26px` không viền + bóng ambient, Floating Pill nav Liquid Glass.
  - **#4 `Metro Block`:** khối màu **bo tròn mềm (`22px`)**, chất lỏng mực nước **có ánh bóng & sóng gradient**, nav chữ lớn trong thanh kính mờ.
  - **#5 `35mm Darkroom`:** ảnh lớn chiếm 60% phía trên bo `24px`, dải thông số Leica bằng kính khói mờ (`smoke glass`), nút màn trập tròn viền kim loại lỏng.
  - **#6 `Transit Timeline`:** trục tàu dọc 24h, ống thủy tinh lỏng đo calo cạnh trái, trạm dừng kính bóng + vạch `NOW` phát sáng dịu.
  - **#7 `Thermal Receipt`:** cuộn hóa đơn giấy mềm bo đầu + răng cưa mịn, đặt trên nền kính tối/sáng có bóng giấy nổi 3D chân thực, nút con dấu kính bóng.

## Lịch sử build
- `2026-12-28` — **v1.0.0** (Run #2, `4e2b5d1`) — `Lumi-unsigned.ipa` (14.4 MB) build thành công trên `macos-26` + Supabase `lumi-journal`.
- `2026-12-28` — **v1.1.0** (Run #4, `6121b44`) — 5 giao diện UI, icon nghệ thuật mới, macro %, auth success UX, fix bug AI tên món cũ, xóa tài khoản + Privacy Policy (`Lumi-v1.1.0-unsigned-ipa`, 16.2 MB).
- `2026-12-28` — **v2.0.0** (Run #5, `0b2f5ff`) — Màn hình `STAT` Tiến độ/Thống kê, TDEE chuẩn (Mifflin-St Jeor + Katch-McArdle), Log tập luyện + tự cộng calo & tính lại macro %, Garmin → Strava sync (Edge Function `strava-sync`), AI đọc ảnh bước chân/buổi tập, fix bug gesture `MomentsScreen` (`Lumi-v2.0.0-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.0.1** (Run #6, `d46df45`) — Sửa toàn bộ 11 lỗi QA (dark mode `OLED Night` reactivity toàn app, `FloatingInstantStack` tự ẩn ở `STAT`/`CFG`, lưới 2 cột & thanh dọc `MomentsScreen`, filter `Tập`, nút `TẬP` 1 dòng, `CaptureModal` 430px web, `ÁP DỤNG & LƯU` TDEE, sync `stepsInput`, preload `Ionicons`) (`Lumi-v2.0.1-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.1.0** (Run #7, `dddd37b`) — Sửa triệt để UI ngày (`DISPLAY_BLACK`, `lineHeight > fontSize`, `AppState` tự lật ngày qua nửa đêm, `JRN` dải 7 ngày động, bấm tiêu đề nhảy về `HÔM NAY`), sửa lưu ảnh gây ô xám (persist URL `https://` vào `AsyncStorage`, copy vào `Documents/`, upload base64 + retry, `EntryVisual` fallback + spinner), thêm hệ thống **Backup DB & Hình ảnh theo từng tài khoản** (`account_backups` + bucket private `lumi-photos-backups` + Edge Function `account-backup` + UI khôi phục/xuất JSON + auto backup mỗi 24h), nới chiều cao `stackStage` ở `MomentsScreen` (`Lumi-v2.1.0-unsigned-ipa`, 16.3 MB).
- `2026-12-29` — **v2.1.1** (Run #8, `83136a5`) — Hotfix `FIELD LOG` bị kéo giãn dọc trên iOS (`thumb` đổi từ `height: '100%'` sang vuông cố định `72×72px`, `logRow` đổi sang `alignItems: 'center'`, `EntryVisual` `<Image>` dùng `position: 'absolute'`) (`Lumi-v2.1.1-unsigned-ipa`, 16.3 MB).
- `2026-12-30` — **v2.2.0** (Run #9, `88a9fa7`) — Đổi tên hiển thị thành **`Vault`** + icon 1024px Liquid Glass / titanium dial / 6-blade hexagonal aperture; 7 kiến trúc UI (`#1`–`#7`) cho trang chính & dock; Strength Log + Voice AI `expo-audio` + 48 bài chuẩn + Lịch tuần + Rest Timer OLED + Epley `1RM`/`PR`; Edit Entry; Weight Trend & `Adaptive TDEE`; AI Weekly Coach; Cloud Sync Dot; `account-backup` v2 + Auto-Prune max 7 bản (`Vault-v2.2.0-unsigned-ipa`, 16.2 MB).
- `2026-12-30` — **v2.3.0** (Run #10, `69aca94`) — Mở rộng đủ 7 kiến trúc UI (`#1`–`#7`) ra toàn bộ app (`LayoutContext` + `LayoutPrimitives`), `Vault-v2.3.0-unsigned-ipa` (16.3 MB).
- `2026-12-30` — **v2.3.1** (Run #11, `buildNumber: 9`) — **3 vòng testing toàn diện (UI + Functional + Native iOS Bundle):**
  - **Fix triệt để lỗi ảnh kẹt loading khi đổi layout (`EntryVisual.tsx`):** thêm `loadedUriCache` toàn cục (mở 0ms khi mount lại giữa `#1`–`#7`), bỏ màn chắn mờ đục che ảnh (`spinnerPill` nhỏ gọn không chặn tương tác), thêm watchdog `3.2s`, `fadeDuration={0}`, `cache: 'force-cache'` trên iOS và `Image.prefetch()` theo khóa URL trong `App.tsx`.
  - **Tăng tương phản toàn bộ 7 kiến trúc (`#1`–`#7`) đạt chuẩn WCAG AA (`>= 4.71:1` ở mọi cặp nút/nhấn, `>= 16:1` cho chữ chính):** làm đậm viền & đổ bóng `GlassCard`, tăng độ rực ambient mesh (`0.30–0.36`), chỉnh nền `#F0EADE` cho Kinfolk / `#DCE5E0` cho Transit / `#0F1412` bàn tối cho Receipt giấy trắng `#FFFFFF`, đổi `#16A34A → #12803B` (Transit `5.03:1`) và `#E63946 → #CC2434` (Darkroom `5.43:1`).
  - **Fix `computeAdaptiveTDEE`** (`spanDays >= 13` cho 14 ngày liên tiếp đạt `confidence: 'high'`), fix icon trắng trên nền vàng ở `CaptureModal` (`camIconBox` dùng `lp.accent2`/`lp.onAccent2`), đồng bộ lightbox `MomentsScreen` theo `lp.*`, fix `remotePhotoKey` cho `Image.prefetch`.
  - **Hotfix Cardio inputs trong `JRN → TẬP TẠ`:** tách riêng UI thông số cardio (`Thời gian`, `Cự ly`, `Pace`, `HR TB`, `Calo đốt`, `Đánh dấu xong`) + `DecimalDraftInput` giữ nguyên dấu chấm khi nhập số thập phân + cập nhật AI parser (`parseStrengthLocally` / `parseStrengthWithAI`) + đồng bộ `FIELD LOG` (`RUN/SWIM/RIDE` khi thuần cardio, tổng hợp tạ + cardio khi buổi hỗn hợp).
