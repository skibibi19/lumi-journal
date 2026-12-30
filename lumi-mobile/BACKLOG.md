# Vault (trước đây: Lumi) — Bug & Feature Backlog

> Ghi chú tích lũy lỗi và ý tưởng mới trong chu kỳ 7 ngày.
> Chỉ bắt đầu sửa & build lại `.ipa` mới khi bạn yêu cầu kích hoạt.
> Phiên bản hiện tại: **v3.0.0** (`Vault-v3.0.0-unsigned.ipa`, `buildNumber: 16`).

## Bugs cần sửa
- [x] **Sổ (`DayOverviewModal`) — Bấm `CHỈNH SỬA` / `MỞ TẬP TẠ` bị văng app trên iOS (v2.3.3 hotfix):**
  1. `DayOverviewModal.tsx` trước đây có `if (!dateKey) return null;` — hủy luôn node `<Modal presentationStyle="pageSheet">` trong cùng frame `visible` chuyển `true → false` gây crash UIKit/Fabric. Đã giữ `<Modal>` luôn mount với `displayDate` cho tới khi slide-down xong.
  2. `<DayOverviewModal>` trước đây đặt **bên trong `<ScrollView>`** của `DiaryScreen.tsx` — đã chuyển ra ngoài làm sibling trong `<View style={{ flex: 1 }}>`.
  3. `CHỈNH SỬA`, `MỞ TẬP TẠ` và chạm vào món ăn/buổi tập/khoảnh khắc trước đây gọi `onClose()` đồng thời với `animateLayout()` (`LayoutAnimation.configureNext`) và/hoặc mở `CaptureModal` (`pageSheet` thứ 2) cùng 1 render tick — đã chuyển sang `closeAndRun()` chờ native **`onDismiss`** (kèm fallback timer cho Android/web) mới thực thi điều hướng hoặc mở `CaptureModal`, và bỏ `animateLayout()` khi chuyển mode `VIẾT`/`TẬP TẠ`.
  4. Giữ `overviewDate` riêng với `overviewOpen` để nội dung không chớp trắng khi modal đang trượt xuống, đồng thời guard `MOOD_META` / `MEAL_META` / `SPORT_META` / `sets` chống undefined.
- [x] **Strength Log / AI Dictate & `REC VOICE` lần 2 bị kẹt load:** Đã sửa triệt để: thêm `AbortController` timeout (`22s` text, `32s` audio, `12s` model list) trong `aiService.ts`, ưu tiên non-lite `flash` khi có `audioBase64` (`preferNonLite: true`), thêm failover khi model trả lỗi `400` audio/mime, thêm `voiceBusyRef` chống double-tap, reset `AVAudioSession` (`allowsRecording: false`) trong `finally`, xóa file `.m4a` tạm cũ sau khi đọc, kiểm tra `file.exists && base64.length > 200`, truyền `RecordingPresets.HIGH_QUALITY` khi `prepareToRecordAsync()`, gắn `draftId` duy nhất cho từng `DraftExercise` (hết xung đột state sau khi xóa & dictate lại), thêm nút xóa nhanh `×` ở ô `aiInput`.
- [x] **Round 1 QA — `DayOverviewModal` sai field `targets.totalCalorieGoal`:** Đã đổi sang `targets.effectiveCalories` từ `computeDailyTargets`.
- [x] **Round 1 QA — Sync offline/online mất ảnh Nhật ký & Tập tạ:** `syncPendingAndPull`, `retryPendingLocalPhotos`, `pushAllToCloud` và `remotePhotoKey` (`Image.prefetch`) trước đây chỉ xử lý `log_entries`, bỏ sót `diary_entries.photoUri` và `strength_sessions.photoUri`. Đã mở rộng đầy đủ 3 bảng & giữ lại ảnh local nếu cloud chưa có URL.
- [x] **Round 1 QA — Nhãn thương hiệu cũ `"Lumi"` & fallback màu `#16A34A`:** Đã đổi toàn bộ chuỗi hiển thị user (`CaptureModal`, `StrengthJournalTab`, `ProgressScreen`, `SettingsScreen`, system prompt `aiService.ts`) sang **`Vault`**, và cập nhật fallback `#16A34A → #12803B` trong `LayoutPrimitives.tsx`.
- [x] **Round 1 QA — `RPE` & `isCardio` edge case:** Đổi ô `RPE` sang `DecimalDraftInput` để giữ nguyên dấu chấm khi nhập `7.5`; sửa kiểm tra `hasMeaningfulCardio` trong `parseStrengthWithAI` để `"cardio": {}` rỗng không biến bài tập tạ thành Cardio.
- [x] **Round 2 QA — `parseStrengthLocally` lỗi nghiêm trọng với `"chạy 5 km, pace 5:30, hr 150, 340 kcal"`:**
  1. `CARDIO_HINT_RE` thiếu chữ `"chạy"` đứng riêng (không kèm `"bộ"`).
  2. Regex cân nặng `/(?:kg|kí|ký|k)/i` thiếu `\b`, khiến `"5 km"` bị nhận thành **`5 kg`** và `"340 kcal"` thành **`340 kg`**, đồng thời `"hr 150"` bị ghép nhầm thành `Barbell Hip Thrust`!
  3. Đã gộp các mảnh thông số cardio phân cách bằng dấu phẩy vào đúng bài cardio liền trước (`PURE_CARDIO_METRIC_CHUNK_RE`).
- [x] **Round 2 QA — `parseStrengthLocally` cắt nhầm dấu phẩy thập phân tiếng Việt (`"squat 82,5kg"`, `"chạy bộ 5,2km"`):** Đổi bộ tách từ `/[\n,;]+/` sang `/[\n;]+|(?<!\d),|,(?!\d)/g` để bảo toàn hoàn toàn số thập phân có dấu phẩy kiểu Việt Nam.
- [x] **CaptureModal / AI nhận diện ảnh:** Reset tên món ăn cũ khi chụp/chọn ảnh mới và luôn cập nhật theo kết quả AI mới ở chế độ nhận diện hình ảnh.
- [x] **MomentsScreen / Instant Stack gesture:** Animation **vuốt ngang lúc xem ảnh bị dính với vuốt dọc xuống (ScrollView)** gây khựng — đã khóa `scrollEnabled={!stackDragging}` và ưu tiên capture gesture ngang (`onMoveShouldSetPanResponderCapture`).

## Tính năng / Cải tiến muốn thêm
- [x] **Vault v3.0.0 — 4.000 Testcase, Kiểm toán Supabase & Nâng cấp Tốc độ Lưu trữ / Loading:**
  - **Sửa 6 lỗi gốc phát hiện từ 4.000 testcases (500 testcases × 8 mảng):**
    1. `tdee.ts`: chặn `macroSplit` âm gây mục tiêu gram âm (`p=-30`, `c=-79`) và `burnedCalories = Infinity/NaN` gây `effectiveCalories = Infinity`.
    2. `exerciseCatalog.ts`: chặn `estimate1RM(NaN, reps)` và `computeExerciseVolume([{ weightKg: NaN }])` trả `NaN`.
    3. `dateUtils.ts`: bổ sung `isValidDateKey`, chặn `formatTime`/`shiftDateKey`/`formatFullDate`/`getShortWeekday` trả `NaN`/`undefined` khi gặp dữ liệu lỗi.
    4. `soundEngine.ts`: sửa lỗi `configureSoundEngine({ enabled, volume })` làm reset `layoutMode` về `'field'` khi không truyền `layoutMode`.
    5. `App.tsx`: thêm mutex + cooldown `24h` lưu cục bộ cho `maybeAutoDailyBackup()` (loại bỏ race condition tạo 2 bản backup trùng nhau cách nhau `61ms` đã phát hiện trực tiếp trên DB!).
    6. Supabase `account-backup` **v3**: kiểm lỗi đầy đủ **cả 9 bảng** khi backup & khôi phục, chạy **song song 5 luồng** cho ảnh (nhanh gấp ~4–5×), báo rõ `skippedPhotos`, siết quyền `REVOKE EXECUTE` hàm `delete_my_account()` khỏi `PUBLIC`/`anon` (chỉ `authenticated`).
  - **Tăng tốc lưu trữ, đồng bộ & mở app:**
    - `storage.ts`: gộp 9 lệnh đọc boot thành **1 `AsyncStorage.multiGet`**, thêm **in-memory cache** (`0ms` đọc) và **write queue tuần tự theo từng key** chống ghi đè đua nhau.
    - `cloudSync.ts`: thêm `runWithConcurrency` (song song 4–6 luồng cho `pushAllLocal`).
    - `App.tsx`: **non-blocking boot** (mở UI ngay lập tức bằng cache cục bộ, sync Cloud chạy nền), prefetch ảnh **lọc trùng + giới hạn 4 luồng**, memoize `todayDiary`, `todayPlan`, `pendingPhotoCount`.
    - `TodayScreen.tsx`: memoize bộ lọc ngày & tổng P/C/F/calo.
    - `EntryVisual.tsx` & `HeroSceneLayers.tsx`: bọc `React.memo` + giới hạn LRU/FIFO `loadedUriCache` tối đa `250` ảnh.
- [x] **Hero Portrait Studio — Ảnh chân dung tùy chỉnh + Hiệu ứng động tự động (v2.7.0):**
  - Cho phép user chọn hoặc chụp ảnh bất kỳ cho 3 slot RPG **`#8`–`#10`** (riêng từng slot hoặc bật áp dụng chung cả 3), mở ngay từ nút **`ĐỔI ẢNH` / `SỬA ẢNH`** trên thẻ Hero hoặc mục **Chân dung Hero & Hiệu ứng động** trong Cài đặt.
  - **Tự động nhận diện PNG tách nền:** chọn ảnh bằng `allowsEditing: false` để giữ kênh alpha (iOS *Nhấn giữ tách chủ thể* PNG); tự đặt chế độ `Tách nền` + bật vòng cổ ngữ xoay sau lưng. Ảnh thường tự chuyển chế độ `Hòa nền` (feather 3 hướng không lộ viền chữ nhật).
  - **3 chế độ hòa trộn:** `Hòa nền` / `Toàn thẻ` / `Tách nền` + thu phóng (`0.88x`–`1.28x`) & chỉnh vị trí dọc (`Cao` / `Giữa` / `Thấp`).
  - **6 tông hào quang tự động + `Tự động`:** `Chú lực`, `Quân vương`, `Gotham`, `Hỏa diệm`, `Lục bảo`, `Noir` (tự đồng bộ màu viền, thanh XP, chỉ số, quest badge & macro strip).
  - **5 kiểu chuyển động 60fps:** `Tàn lửa`, `Mưa rơi`, `Cổ ngữ` (vòng vector SVG sắc nét xoay vô hạn), `Sóng khí` (vòng xung kích nở ra), `Tĩnh lặng`, kèm cường độ `Nhẹ` / `Vừa` / `Mạnh`, bật/tắt vòng cổ ngữ, tia chớp sấm và dòng mô tả riêng.
  - Lưu cục bộ an toàn bằng `persistPhotoToDocuments` (giữ đuôi `.png`/`.webp`/`.jpg`), dọn file cũ khi đổi ảnh, không thay đổi schema Supabase, 100% offline.
- [x] **Unified Day Dossier + Chụp/Chọn ảnh cho Nhật ký viết & Tập tạ (v2.3.2):**
  - Thêm nút **Chụp ảnh / Chọn ảnh / Xóa ảnh** ngay trong **`JRN → VIẾT`** (`DiaryEntry.photoUri` + DB `diary_entries.photo_url` + bucket `lumi-photos`).
  - Thêm nút **Chụp ảnh / Chọn ảnh / Xóa ảnh** ngay trong **`JRN → TẬP TẠ`** (`StrengthSession.photoUri` + DB `strength_sessions.photo_url` + đồng bộ thẳng sang `FIELD LOG` để hiển thị ảnh buổi tập thật thay vì ép icon gym mặc định).
  - **Cửa sổ Tổng quan Ngày (`DayOverviewModal`):** hỗ trợ cả 7 kiến trúc UI (`#1`–`#7` + giấy cuộn `#7 Receipt`), mở khi chạm vào bất kỳ ngày nào trong `ARCHIVE` hoặc nút `XEM NGÀY` — hiển thị **KPI Nạp / Đốt / Mục tiêu / P·C·F**, **Nhật ký viết + Ảnh nhật ký + nút `CHỈNH SỬA`**, **Món đã ăn kèm ảnh vuông & macro (chạm để sửa)**, **Tập tạ/Cardio kèm ảnh buổi tập, Volume & PR + nút `MỞ TẬP TẠ`**, **Khoảnh khắc khác**.
  - **Mỗi ngày 1 nhật ký duy nhất, chỉnh sửa thoải mái:** `id = diary-${date}` + `UNIQUE (user_id, date)`, nút tự chuyển `LƯU NHẬT KÝ` / `CẬP NHẬT NHẬT KÝ`.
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
- `2026-12-30` — **v2.3.2** (Run #13, `buildNumber: 10`) — **Unified Day Dossier + Ảnh Nhật ký & Tập tạ + Fix AI Dictate/Voice lần 2 + 3 vòng QA thực tế:**
  - Migration DB trực tiếp trên Supabase: thêm cột `photo_url` cho `public.diary_entries` & `public.strength_sessions` (`cloudSync`, `storage`, `syncPendingAndPull`, `retryPendingLocalPhotos`, `pushAllToCloud`, `Image.prefetch`).
  - Tạo **`DayOverviewModal.tsx`** ("cửa sổ 1 chạm" cho mọi ngày trong `ARCHIVE` hoặc nút `XEM NGÀY`), thêm chụp/chọn/xóa ảnh trong **`JRN → VIẾT`** & **`JRN → TẬP TẠ`** (thay icon gym mặc định trên `FIELD LOG` khi có ảnh thật), giữ nguyên cơ chế 1 nhật ký/ngày có thể chỉnh sửa thoải mái.
  - Sửa triệt để lỗi **`REC VOICE` / AI Dictate lần 2 bị treo load** (`AbortController` timeout, ưu tiên non-lite `flash` cho audio, `voiceBusyRef`, `AVAudioSession` release, dọn file `.m4a` cũ, `draftId` riêng chống đụng state, nút `×` xóa nhanh).
  - **3 vòng QA người dùng thật (`14/14` unit + WCAG AA tests, `13/13` ảnh Supabase HTTP `200`, `tsc --noEmit` = `0`, web + iOS Hermes bundle = `0`):** sửa thêm lỗi `totalCalorieGoal` → `effectiveCalories`, lỗi đồng bộ offline/online cho ảnh nhật ký/tập tạ, lỗi `parseStrengthLocally` hiểu nhầm `"5 km"`/`"340 kcal"` thành `kg` và cắt nhầm dấu phẩy thập phân Việt (`"82,5kg"`, `"5,2km"`), lỗi `"cardio": {}`, đổi `RPE` sang `DecimalDraftInput`, và dọn nốt chữ `"Lumi"` cũ sang `"Vault"`.
- `2026-12-30` — **v2.3.3** (Run #14, `buildNumber: 11`) — **Hotfix crash iOS khi bấm `CHỈNH SỬA` / `MỞ TẬP TẠ` trong `Sổ` (`DayOverviewModal`):** giữ `<Modal>` luôn mount khi dismiss, chuyển `<DayOverviewModal>` ra khỏi `<ScrollView>`, chờ native `onDismiss` qua `closeAndRun()` trước khi chuyển mode / mở `CaptureModal`, bỏ `animateLayout()` xung đột Fabric, giữ `overviewDate` khi slide-down & thêm fallback meta/array guards.
- `2026-12-30` — **v2.4.0** (Run #15, `buildNumber: 12`) — **Thanh trượt Liquid Glass kiểu iOS 26 + 7 bộ Sound FX riêng theo từng layout:**
  - Nâng cấp **`LiquidDock.tsx`** (`SlidingDockRail`) cho đủ **7 thanh điều hướng** (`#1 Field` → `#7 Thermal Receipt`): viên kính mờ trượt mượt đàn hồi (có stretch + specular rim lift), hỗ trợ cả **chạm** lẫn **giữ & vuốt trượt liên tục ngang thanh dock** kèm rung `haptics` & tiếng tick ở mỗi tab.
  - Tạo **`SlidingSegmented.tsx`** (GPU `translateX` + `scaleX` stretch + kéo trượt ngón tay) và áp dụng toàn app: `DiaryScreen` (`VIẾT`/`TẬP TẠ`), `CaptureModal` (`Món ăn`/`Tập luyện`/`Ảnh`), `AIScreen` (`Nhanh`/`Tư duy`/`Web`), `ProgressScreen` (`7D`/`14D`/`30D`), `MomentsScreen` (`Tất cả`/`Ảnh`/`Món`/`Tập` + `Stack`/`Grid`), và `SettingsScreen` (âm lượng `Nhẹ`/`Vừa`/`Rõ`).
  - Tổng hợp mới **28 file `.wav` offline** (`assets/sounds/`, **178.3 KB**) cho 7 bộ âm thanh riêng (`OP-1 Mechanical`, `Cotton & Cedar`, `Liquid Glass`, `FM Transit Blip`, `Leica M Shutter`, `Shinkansen Chime`, `Thermal Register`) × 4 cues (`tap`, `switch`, `capture`, `success`), chạy qua **`soundEngine.ts`** (`expo-audio`, `mixWithOthers`, tự tạm ngưng khi `REC VOICE`, tôn trọng công tắc im lặng iPhone) + mục nghe thử trực tiếp trong Cài đặt.
- `2026-12-30` — **v2.5.0** (Run #16, `buildNumber: 13`) — **3 Anime Live RPG Layouts (`#8`–`#10`) + Hào quang động + 3 bộ Sound FX mới + Cài skill GitHub (`ui-ux-pro-max`, `design`, `ui-animation`, `animate`):**
  - **`#8 Cursed Domain` (Jujutsu Kaisen):** tím chàm `#6D4AFF` + cyan `#00E5FF` + tia crimson, vòng Lãnh Địa xoay chậm, hào quang thở, nhân vật gốc cel-shaded + âm thanh `Domain Resonance`.
  - **`#9 Black Grimoire` (Black Clover):** đỏ phản phép `#E11D38` + vàng cổ `#F4B942`, ấn ma pháp lục giác xoay, lửa phản ma thuật động + âm thanh `Grimoire & Iron`.
  - **`#10 Breathing Blade` (Hơi Thở Mặt Trời / Demon Slayer):** lửa cam `#FF4F17` + vàng hổ phách `#FFB800` + sương nước `#38BDF8`, vòng ấn 8 cánh xoay, tàn lửa bay lên động + âm thanh `Nichirin Flame`.
  - **`AnimeLayoutView.tsx`:** HUD chuẩn RPG (`DAY / 66`, streak/trophy/XP thật từ dữ liệu Vault, `LV` + thanh XP 10 vạch, 5 chỉ số `CON/FOC/DIS/STR/WIS`, Rank Crest, `DAILY QUEST` & thẻ nhiệm vụ full-bleed ảnh có scrim đọc rõ chữ).
  - Thêm 3 bộ WAV anime (**12 file, 110.8 KB**) + 3 tranh gốc tối ưu (**204 KB**) + hình nền hạt lửa/năng lượng bay động trên `LayoutMeshBackdrop`.
- `2026-12-30` — **v2.6.0** (Run #17, `buildNumber: 14`) — **Tích hợp trực tiếp 3 bộ Wallpaper Engine `scene.pkg` đa lớp thật (`#8 Toji Fushiguro`, `#9 Sung Jinwoo`, `#10 The Batman 2022`):**
  - **`#8 Toji Fushiguro` (*Jujutsu Kaisen*):** tách nền `toji_hero.png`, mặt trăng tím + chữ 伏黒甚爾 (`toji_moon.png` thở nhẹ), dây xích đung đưa parallax (`toji_chain.png`).
  - **`#9 Sung Jinwoo` (*Solo Leveling*):** ghép chuẩn `CHARSHEET.png` (`jinwoo_hero.png` — mắt vàng phát sáng + tóc + tay cầm dao găm), vòng cổ ngữ xoay 360° (`jinwoo_ring.png`), nền Shadow Energy (`jinwoo_bg.jpg`), đổi bảng màu tím-xanh Monarch + bộ âm thanh **`Solo Leveling · System`** (*ping hologram, chém dao bóng tối, Level Up*).
  - **`#10 The Batman 2022` (*Stand in Red*):** bóng Batman dơi đỏ (`batman_hero.png`), nền mưa đỏ Gotham (`batman_bg.jpg`), mưa rơi chéo liên tục + chớp sấm chớp lóe mỗi ~5s + bộ âm thanh **`Batman · Gotham Noir`** (*bước chân mưa, áo choàng, sấm rền & kèn đồng noir 2 nốt*).
  - *Giữ nguyên ID (`jujutsu`, `clover`, `slayer`) để không làm mất lựa chọn đã lưu trên iPhone!*
