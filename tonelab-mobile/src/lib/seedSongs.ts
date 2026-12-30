import type { SongItem } from '../types';

/**
 * Built-in offline songbook: public-domain Vietnamese/international melodies
 * and classic chord-progression practice charts (HopAmChuan `[Chord]lyric` format).
 * Users can paste, import, edit, transpose, and save any songs locally.
 */
export const SEED_SONGS: SongItem[] = [
  {
    id: 'trong-com',
    title: 'Trống Cơm',
    artist: 'Dân ca Bắc Bộ (Public Domain)',
    key: 'C',
    tempoBpm: 108,
    rhythm: 'Folk 2/4',
    tags: ['Dân ca', 'Cơ bản', 'C–G–F'],
    body: `[Intro]
[C]   [F]   [G7]   [C]

[Verse 1]
Tình [C]bằng có cái trống [G]cơm
Khen [F]ai khéo vỗ ấy [G]mấy bông mà nên [C]bông
Một [C]bầy tang tình con [Am]nhện
Ấy [F]mấy giăng tơ, giăng [G]tơ đi tìm [C]mối

[Điệp khúc]
Em đi tìm [F]chồng, ấy [G]mấy đi tìm [C]mối
Duyên [Am]nợ đôi ta, ấy [Dm]mấy duyên nợ [G]đôi ta
Nhớ ai [F]mà lòng, nhớ [G]ai mà lòng bâng [C]khuâng`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'happy-birthday',
    title: 'Chúc Mừng Sinh Nhật',
    artist: 'Traditional (Public Domain)',
    key: 'G',
    tempoBpm: 112,
    rhythm: 'Waltz 3/4',
    tags: ['Cơ bản', 'Đệm tiệc', '3/4'],
    body: `[Verse 1]
Chúc mừng [G]sinh nhật bạn thân [D]ơi
Chúc mừng [D7]sinh nhật thật nhiều [G]vui
Chúc mừng [G7]sinh nhật bao ước [C]mơ
Nụ cười [G]luôn sáng [D]mãi trên [G]môi`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'canon-ballad',
    title: 'Vòng Hòa Âm Canon (Pachelbel)',
    artist: 'Practice Chart · Acoustic',
    key: 'C',
    tempoBpm: 76,
    rhythm: 'Ballad 4/4',
    tags: ['Luyện tập', 'Ballad', 'Canon'],
    body: `[Intro]
[C]   [G]   [Am]   [Em]   [F]   [C]   [Dm]   [G]

[Verse 1]
[C]Sáng sớm nắng khẽ [G]rơi qua khung cửa
[Am]Từng phím đàn khẽ [Em]ngân nhẹ trong gió
[F]Đôi bàn tay học [C]cách giữ từng nốt
[Dm]Để âm vang nối [G]nhịp với con tim

[Điệp khúc]
[C]Cứ chậm rãi hát [G]theo vòng Canon
[Am]Mỗi hợp âm dệt [Em]nên một câu chuyện
[F]Vang từ thấp rồi [C]bay lên cao mãi
[Dm]Lắng tai nghe đúng [G]tông rồi ngân [C]dài`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'vn-ballad-circle',
    title: 'Vòng Ballad Việt (Am – F – C – G)',
    artist: 'Practice Chart · Slow Surf',
    key: 'Am',
    tempoBpm: 72,
    rhythm: 'Slow Surf 4/4',
    tags: ['Ballad', 'La thứ', 'Chuyển nhanh'],
    body: `[Intro]
[Am]   [F]   [C]   [G]   [Dm]   [E7]   [Am]

[Verse 1]
[Am]Chiều buông chậm xuống trên con [F]phố quen
[C]Đèn vàng hắt bóng qua hàng [G]cây cao
[Am]Cầm cây đàn cũ ngân một [F]khúc ca
[Dm]Nghe từng quãng thứ trôi vào [E7]đêm sâu

[Điệp khúc]
Giữ hơi [Am]sâu rồi phiêu theo [F]tiếng đàn
Từ [C]trầm đến cao vẫn luôn [G]đúng tông
Từng nhịp [Dm]phách rõ ràng trong [Am]lòng tay
Để lời [F]hát ngân vang [E7]thật êm [Am]ái`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    artist: 'Traditional Hymn (Public Domain)',
    key: 'G',
    tempoBpm: 84,
    rhythm: 'Waltz 3/4',
    tags: ['US-UK', 'Cơ bản', '3/4'],
    body: `[Verse 1]
A-[G]mazing grace, how [C]sweet the [G]sound
That saved a wretch like [D]me [D7]
I [G]once was lost, but [C]now I'm [G]found
Was blind, but [Em]now [D]I [G]see

[Verse 2]
'Twas [G]grace that taught my [C]heart to [G]fear
And grace my fears re-[D]lieved [D7]
How [G]precious did that [C]grace ap-[G]pear
The hour I [Em]first [D]be-[G]lieved`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'auld-lang-syne',
    title: 'Auld Lang Syne (Bài Ca Tạm Biệt)',
    artist: 'Robert Burns (Public Domain)',
    key: 'F',
    tempoBpm: 92,
    rhythm: 'Slow 4/4',
    tags: ['US-UK', 'Ballad', 'Capo'],
    body: `[Verse 1]
Should [F]auld acquaintance [C]be forgot
And [Dm]never brought to [Bb]mind
Should [F]auld acquaintance [C]be forgot
And [Dm]auld [Bb]lang [C]syne [F]

[Chorus]
For [F]auld lang [C]syne, my dear
For [Dm]auld lang [Bb]syne
We'll [F]take a cup of [C]kindness yet
For [Dm]auld [Bb]lang [C]syne [F]`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'pop-four-chord',
    title: 'Pop 4 Hợp Âm (I – V – vi – IV)',
    artist: 'Practice Chart · Capo Guide',
    key: 'G',
    tempoBpm: 96,
    rhythm: 'Pop Strum 4/4',
    tags: ['Pop', 'Luyện tập', 'Đệm hát'],
    body: `[Intro]
[G]   [D]   [Em]   [C]

[Verse 1]
[G]Chỉ bốn hợp âm thôi là [D]hát được cả trăm bài
[Em]Luyện chuyển đều tay không bị [C]vấp ở ô nhịp hai
[G]Thử kẹp thêm Capo lên [D]ngăn hai hoặc ngăn tư
[Em]Để giọng vừa tầm hát thật [C]nhẹ chẳng hụt hơi

[Điệp khúc]
Cứ quạt [G]Xuống · Xuống Lên · [D]Lên Xuống Lên
Mắt nhìn [Em]theo vạch sáng và [C]giữ chắc nhịp chân`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'twinkle-ear',
    title: 'Twinkle Twinkle (Luyện Quãng 5)',
    artist: 'Traditional (Public Domain)',
    key: 'C',
    tempoBpm: 100,
    rhythm: '4/4',
    tags: ['Cơ bản', 'Cảm âm', 'Trẻ em'],
    body: `[Verse 1]
[C]Twinkle twinkle [F]little [C]star
[F]How I [C]wonder [G7]what you [C]are
[C]Up a-[F]bove the [C]world so [G]high
[C]Like a [F]diamond [C]in the [G]sky
[C]Twinkle twinkle [F]little [C]star
[F]How I [C]wonder [G7]what you [C]are`,
    updatedAt: '2026-12-30T00:00:00.000Z',
  },
];
