# ToneLab (`TL-01`) — iOS Music Practice & Theory App

App âm nhạc chạy trên iOS (Expo SDK 58 + React Native 0.88 + custom Swift native DSP module **`ToneDSP`** dùng `AVAudioEngine` + `Accelerate/vDSP`), build unsigned `.ipa` qua GitHub Actions và cài lên iPhone bằng `iloader` / SideStore giống Vault.

## Tính năng v1.0.0 (Phase 1)

1. **`[01 // DÒ NỐT]` Tuner & Pitch Trace**:
   - YIN pitch detection + parabolic interpolation chính xác tới từng cent (`55 Hz – 1400 Hz`).
   - Dãy cao độ chạy realtime (`react-native-svg`) + thanh LED 21 đoạn `-50¢ .. 0¢ .. +50¢`.
   - Preset dây Guitar / Ukulele / Bass (chạm dây để phát âm chuẩn + khóa mục tiêu).
   - Monitor **Chroma 12 nốt** (`vDSP` FFT) chuẩn bị sẵn cho Phase 2/3.
2. **`[02 // NHẠC LÝ]` Theory Deck**:
   - 4 nhạc cụ tương tác: **Piano**, **Guitar**, **Ukulele**, **Kalimba** với âm thanh tổng hợp trực tiếp trong `SynthEngine.swift` (không trễ).
   - Khuông nhạc khóa Sol SVG trực quan, khám phá âm giai & hợp âm diatonic (I–vii°).
   - Chế độ **Dictate qua Mic**: 6 bài luyện tập chấm cao độ realtime bằng micro thật (báo cao/thấp, giữ đúng nốt để qua bước).
3. **`[03 // CẢM ÂM]` Ear Lab**:
   - 4 bài luyện: **Nốt đơn**, **Quãng (kèm mẹo nhớ tiếng Việt)**, **Hợp âm**, **Giai điệu (Dictation trên Piano)**.
   - 3 cấp độ khó, 4 âm sắc nhạc cụ, lưu điểm & streak offline (`AsyncStorage`).
4. **`[04 // HỢP ÂM]` Songbook (kiểu Hợp Âm Chuẩn)**:
   - Parser/renderer định dạng `[C]Lời bài hát [Am]...`.
   - Dịch tone (`-6 .. +6`), tính **Capo**, tự cuộn (Auto-scroll + tốc độ), chỉnh cỡ chữ, chia sẻ.
   - Chạm bất kỳ hợp âm nào để xem thế bấm **Guitar + Ukulele SVG** và quạt mẫu.
   - Tự thêm/dán bài hát cá nhân và lưu offline.
5. **`[05 // STUDIO]` Lab & Gear**:
   - Máy đếm nhịp phần cứng (40–220 BPM, Tap tempo, `2/4`, `3/4`, `4/4`, `6/8`).
   - Từ điển tra cứu 84 thế bấm hợp âm.
   - Hiệu chuẩn `A4` (`432/440/442 Hz`), `Noise Gate`, chuyển tên nốt `C/D/E ↔ Đô/Rê/Mi`, chẩn đoán engine.

## Cấu trúc build unsigned `.ipa` cho `iloader`

- Workflow riêng: [`.github/workflows/build-tonelab-ipa.yml`](../.github/workflows/build-tonelab-ipa.yml) (tách biệt khỏi Vault `com.lumi.journal`).
- Bundle ID riêng: `com.tonelab.music`.
- Artifact đầu ra: `ToneLab-v1.0.0-unsigned.ipa`.

### Cách build trên GitHub Actions

1. Commit & push thư mục `tonelab-mobile/` và `.github/workflows/build-tonelab-ipa.yml` lên repo GitHub.
2. Vào tab **Actions** → chọn **Build ToneLab Unsigned iOS IPA (Free / iloader)** → bấm **Run workflow**.
3. Tải artifact `ToneLab-v1.0.0-unsigned-ipa`, giải nén lấy `.ipa` rồi nạp vào iPhone qua **iloader** / SideStore.

> **Lưu ý:** Tài khoản Apple ID miễn phí giới hạn tối đa 3 app sideload cùng lúc trên iPhone.

## Chạy thử nhanh trên máy tính (Web fallback)

```bash
cd tonelab-mobile
npm install --legacy-peer-deps
npx expo start --web
```

Trên web, `modules/tone-dsp/index.ts` tự dùng **Web Audio API fallback** (synth + mic YIN trên trình duyệt). Trên iPhone cài từ IPA sẽ tự chạy **Native `AVAudioEngine` + `vDSP`**.

## Lộ trình tiếp theo

- **Phase 2 — Karaoke Pitch Ribbon**: Nhập MP3/M4A karaoke → dò key/hợp âm & hiển thị dãy cao độ chạy song song để chỉnh giọng cao/thấp theo cents (hỗ trợ thêm vocal guide / MIDI).
- **Phase 3 — Vừa đàn vừa hát**: Kết hợp Chroma 12 nốt (nhận diện hợp âm đang đàn) + bám cao độ giọng hát realtime.
