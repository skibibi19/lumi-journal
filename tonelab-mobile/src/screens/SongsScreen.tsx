import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BORDER, COLORS, FONTS } from '../theme';
import type { SongItem } from '../types';
import {
  extractUniqueChords,
  parseChordSheet,
  transposeChordToken,
  shouldPreferFlats,
} from '../lib/chordSheetParser';
import { getChordMidis, getChordVoicing } from '../lib/chordLibrary';
import { ToneDSP } from '../../modules/tone-dsp';
import {
  HardwarePress,
  PlateCard,
  ScreenHeader,
  TapeLabel,
  triggerHaptic,
} from '../components/HardwareUI';
import { ChordDiagram } from '../components/ChordDiagram';

const FILTER_TAGS = ['TẤT CẢ', 'YÊU THÍCH', 'CƠ BẢN', 'BALLAD', 'DÂN CA', 'US-UK', 'TỰ THÊM'];

export function SongsScreen({
  songs,
  onSaveSongs,
}: {
  songs: SongItem[];
  onSaveSongs: (next: SongItem[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState('TẤT CẢ');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);

  // Reader state
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [fontScale, setFontScale] = useState(1);
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollYRef = useRef(0);

  // Chord popup modal
  const [chordModalSymbol, setChordModalSymbol] = useState<string | null>(null);

  // Import/Add song modal
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newKey, setNewKey] = useState('C');
  const [newRhythm, setNewRhythm] = useState('Ballad 4/4');
  const [newBody, setNewBody] = useState(
    '[Verse 1]\n[C]Dán lời kèm hợp âm [G]trong ngoặc vuông\n[Am]Nhấn Lưu để dịch tone và [F]kẹp Capo ngay'
  );

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) ?? null,
    [songs, selectedSongId]
  );

  // Auto-scroll timer
  useEffect(() => {
    if (!autoScroll || !selectedSong) return;
    const id = setInterval(() => {
      scrollYRef.current += 1.2 * scrollSpeed;
      scrollRef.current?.scrollTo({ y: scrollYRef.current, animated: false });
    }, 32);
    return () => clearInterval(id);
  }, [autoScroll, scrollSpeed, selectedSong]);

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter((s) => {
      if (activeTag === 'YÊU THÍCH' && !s.isFavorite) return false;
      if (activeTag === 'TỰ THÊM') {
        if (!s.isUserCreated) return false;
      } else if (
        activeTag !== 'TẤT CẢ' &&
        activeTag !== 'YÊU THÍCH' &&
        !s.tags.some((t) => t.toUpperCase() === activeTag)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q)
      );
    });
  }, [songs, query, activeTag]);

  const toggleFavorite = (id: string) => {
    const next = songs.map((s) => (s.id === id ? { ...s, isFavorite: !s.isFavorite } : s));
    onSaveSongs(next);
  };

  const handleDeleteSong = (song: SongItem) => {
    Alert.alert('Xóa bài hát?', `Xóa "${song.title}" khỏi kho cá nhân?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => {
          onSaveSongs(songs.filter((s) => s.id !== song.id));
          setSelectedSongId(null);
        },
      },
    ]);
  };

  const handleAddSong = () => {
    if (!newTitle.trim() || !newBody.trim()) {
      Alert.alert('Thiếu thông tin', 'Nhập tên bài hát và lời có hợp âm [C] nhé.');
      return;
    }
    const created: SongItem = {
      id: `user-${Date.now()}`,
      title: newTitle.trim(),
      artist: newArtist.trim() || 'Tự thêm',
      key: newKey.trim() || 'C',
      rhythm: newRhythm.trim() || '4/4',
      tags: ['Tự thêm'],
      body: newBody.trim(),
      isUserCreated: true,
      updatedAt: new Date().toISOString(),
    };
    onSaveSongs([created, ...songs]);
    setAddOpen(false);
    setNewTitle('');
    setNewArtist('');
    setSelectedSongId(created.id);
    setTranspose(0);
    setCapo(0);
    triggerHaptic('success');
  };

  // --- Song Reader View ---
  if (selectedSong) {
    const shapeOffset = transpose - capo;
    const soundingKey = transposeChordToken(
      selectedSong.key,
      transpose,
      shouldPreferFlats(selectedSong.key, transpose)
    );
    const shapeKey = transposeChordToken(
      selectedSong.key,
      shapeOffset,
      shouldPreferFlats(selectedSong.key, shapeOffset)
    );
    const parsedLines = parseChordSheet(selectedSong.body, shapeOffset, selectedSong.key);
    const uniqueChords = extractUniqueChords(selectedSong.body, shapeOffset, selectedSong.key);

    return (
      <View style={{ flex: 1 }}>
        {/* Sticky Top Bar */}
        <View style={styles.readerHeader}>
          <Pressable
            onPress={() => {
              setAutoScroll(false);
              setSelectedSongId(null);
            }}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={18} color={COLORS.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.readerTitle} numberOfLines={1}>
              {selectedSong.title}
            </Text>
            <Text style={styles.readerMeta} numberOfLines={1}>
              {selectedSong.artist} · {selectedSong.rhythm ?? '4/4'}
            </Text>
          </View>
          <Pressable onPress={() => toggleFavorite(selectedSong.id)} style={styles.iconAction}>
            <Ionicons
              name={selectedSong.isFavorite ? 'star' : 'star-outline'}
              size={18}
              color={selectedSong.isFavorite ? COLORS.signal : COLORS.ink}
            />
          </Pressable>
          <Pressable
            onPress={() =>
              Share.share({
                title: selectedSong.title,
                message: `${selectedSong.title} (Tone ${soundingKey}${capo > 0 ? `, Capo ${capo} đánh ${shapeKey}` : ''})\n\n${selectedSong.body}`,
              }).catch(() => {})
            }
            style={styles.iconAction}
          >
            <Ionicons name="share-outline" size={18} color={COLORS.ink} />
          </Pressable>
          {selectedSong.isUserCreated && (
            <Pressable onPress={() => handleDeleteSong(selectedSong)} style={styles.iconAction}>
              <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
            </Pressable>
          )}
        </View>

        {/* Control Deck (Transpose, Capo, Scroll, Font) */}
        <View style={styles.controlDeck}>
          <View style={styles.controlGroup}>
            <Text style={styles.controlLabel}>TONE: {soundingKey}</Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => setTranspose((t) => Math.max(-6, t - 1))} style={styles.stepBtn}>
                <Text style={styles.stepText}>-</Text>
              </Pressable>
              <Text style={styles.stepVal}>{transpose >= 0 ? `+${transpose}` : transpose}</Text>
              <Pressable onPress={() => setTranspose((t) => Math.min(6, t + 1))} style={styles.stepBtn}>
                <Text style={styles.stepText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.controlGroup}>
            <Text style={styles.controlLabel}>
              CAPO {capo} {capo > 0 ? `(${shapeKey})` : ''}
            </Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => setCapo((c) => Math.max(0, c - 1))} style={styles.stepBtn}>
                <Text style={styles.stepText}>-</Text>
              </Pressable>
              <Text style={styles.stepVal}>{capo}</Text>
              <Pressable onPress={() => setCapo((c) => Math.min(7, c + 1))} style={styles.stepBtn}>
                <Text style={styles.stepText}>+</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={() => setAutoScroll((v) => !v)}
            style={[styles.miniToggle, autoScroll && { backgroundColor: COLORS.signal }]}
          >
            <Ionicons
              name={autoScroll ? 'pause' : 'play'}
              size={12}
              color={autoScroll ? COLORS.white : COLORS.ink}
            />
            <Text style={[styles.miniToggleText, autoScroll && { color: COLORS.white }]}>
              CUỘN
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setFontScale((f) => (f >= 1.25 ? 0.9 : Number((f + 0.15).toFixed(2))))}
            style={styles.miniToggle}
          >
            <Text style={styles.miniToggleText}>A±</Text>
          </Pressable>
        </View>

        {autoScroll && (
          <View style={styles.speedBar}>
            <Text style={styles.speedLabel}>TỐC ĐỘ CUỘN:</Text>
            {[0.5, 1, 1.5, 2].map((sp) => (
              <Pressable
                key={sp}
                onPress={() => setScrollSpeed(sp)}
                style={[styles.speedChip, scrollSpeed === sp && { backgroundColor: COLORS.volt }]}
              >
                <Text style={styles.speedChipText}>{sp}x</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Unique Chords Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, borderBottomWidth: 1.5, borderBottomColor: COLORS.ink, backgroundColor: COLORS.surface }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}
        >
          {uniqueChords.map((sym) => (
            <Pressable
              key={sym}
              onPress={() => {
                setChordModalSymbol(sym);
                ToneDSP.playChord(getChordMidis(sym, 'guitar'), 'guitar', 34, 1.4, 0.8);
              }}
              style={styles.chordBadgeBtn}
            >
              <Text style={styles.chordBadgeText}>{sym}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Chord Sheet Content */}
        <ScrollView
          ref={scrollRef}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        >
          <PlateCard shadow={false} style={{ padding: 14 }}>
            {parsedLines.map((line, idx) => {
              if (line.kind === 'empty') {
                return <View key={idx} style={{ height: 14 }} />;
              }
              if (line.kind === 'section') {
                return (
                  <TapeLabel
                    key={idx}
                    text={line.label}
                    tone="ink"
                    style={{ marginTop: 10, marginBottom: 6 }}
                  />
                );
              }
              return (
                <View key={idx} style={styles.chordLineWrap}>
                  {line.segments.map((seg, sIdx) => (
                    <View key={sIdx} style={styles.segmentCol}>
                      {seg.chord ? (
                        <Pressable
                          onPress={() => {
                            setChordModalSymbol(seg.chord);
                            ToneDSP.playChord(getChordMidis(seg.chord!, 'guitar'), 'guitar', 32, 1.4, 0.8);
                          }}
                        >
                          <Text style={[styles.inlineChord, { fontSize: 13 * fontScale }]}>
                            {seg.chord}
                          </Text>
                        </Pressable>
                      ) : (
                        <Text style={[styles.inlineChord, { opacity: 0, fontSize: 13 * fontScale }]}>
                          {' '}
                        </Text>
                      )}
                      <Text style={[styles.inlineLyric, { fontSize: 14.5 * fontScale }]}>
                        {seg.text}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </PlateCard>
        </ScrollView>

        {/* Chord Voicing Diagram Modal */}
        <ChordDetailModal
          symbol={chordModalSymbol}
          onClose={() => setChordModalSymbol(null)}
        />
      </View>
    );
  }

  // --- Song List View ---
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        code="04 // SỔ HỢP ÂM CHUẨN"
        title="Songbook"
        right={
          <HardwarePress
            shadowOffset={2}
            onPress={() => setAddOpen(true)}
            innerStyle={styles.addBtn}
          >
            <Ionicons name="add" size={16} color={COLORS.ink} />
            <Text style={styles.addBtnText}>THÊM</Text>
          </HardwarePress>
        }
      />

      {/* Search bar */}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={16} color={COLORS.inkMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Tìm tên bài, ca sĩ, hoặc tông (vd: Am, G)..."
          placeholderTextColor={COLORS.inkFaint}
          style={styles.searchInput}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={16} color={COLORS.inkMuted} />
          </Pressable>
        )}
      </View>

      {/* Filter tags */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingVertical: 10 }}
      >
        {FILTER_TAGS.map((tag) => {
          const active = activeTag === tag;
          return (
            <Pressable
              key={tag}
              onPress={() => setActiveTag(tag)}
              style={[styles.tagChip, active && styles.tagChipActive]}
            >
              <Text style={[styles.tagChipText, active && { color: COLORS.volt }]}>{tag}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Song list */}
      <View style={{ gap: 10 }}>
        {filteredSongs.length === 0 ? (
          <PlateCard>
            <Text style={styles.emptyText}>
              Chưa có bài hát phù hợp. Nhấn "+ THÊM" để dán hợp âm bất kỳ theo định dạng [C]lời [Am]...
            </Text>
          </PlateCard>
        ) : (
          filteredSongs.map((song, idx) => (
            <HardwarePress
              key={song.id}
              shadowOffset={2}
              onPress={() => {
                setTranspose(0);
                setCapo(0);
                setAutoScroll(false);
                scrollYRef.current = 0;
                setSelectedSongId(song.id);
              }}
              innerStyle={styles.songRow}
            >
              <View style={styles.keyBox}>
                <Text style={styles.keyBoxText}>{song.key}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.songTitle} numberOfLines={1}>
                  {song.title}
                </Text>
                <Text style={styles.songMeta} numberOfLines={1}>
                  {String(idx + 1).padStart(2, '0')} · {song.artist} · {song.rhythm ?? '4/4'}
                </Text>
              </View>
              <Pressable onPress={() => toggleFavorite(song.id)} hitSlop={8}>
                <Ionicons
                  name={song.isFavorite ? 'star' : 'star-outline'}
                  size={18}
                  color={song.isFavorite ? COLORS.signal : COLORS.inkMuted}
                />
              </Pressable>
            </HardwarePress>
          ))
        )}
      </View>

      <Text style={styles.disclaimer}>
        Kho mặc định chứa dân ca / bản public-domain và vòng hòa âm mẫu để luyện tập. Bạn có thể tự dán, lưu trữ, dịch tone & kẹp Capo mọi bài hát cá nhân ngay trong máy (offline).
      </Text>

      {/* Add / Import Modal */}
      <Modal visible={addOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <TapeLabel text="NHẬP BÀI HÁT MỚI" tone="signal" />
              <Pressable onPress={() => setAddOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.ink} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>TÊN BÀI HÁT *</Text>
              <TextInput
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="VD: Bài hát của tôi"
                placeholderTextColor={COLORS.inkFaint}
                style={styles.textField}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 2 }}>
                  <Text style={styles.inputLabel}>TÁC GIẢ / GHI CHÚ</Text>
                  <TextInput
                    value={newArtist}
                    onChangeText={setNewArtist}
                    placeholder="Ca sĩ / Band"
                    placeholderTextColor={COLORS.inkFaint}
                    style={styles.textField}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>TÔNG GỐC</Text>
                  <TextInput
                    value={newKey}
                    onChangeText={setNewKey}
                    placeholder="Am"
                    placeholderTextColor={COLORS.inkFaint}
                    style={styles.textField}
                  />
                </View>
              </View>
              <Text style={styles.inputLabel}>ĐIỆU / NHỊP</Text>
              <TextInput
                value={newRhythm}
                onChangeText={setNewRhythm}
                placeholder="Ballad 4/4, Slow Surf..."
                placeholderTextColor={COLORS.inkFaint}
                style={styles.textField}
              />
              <Text style={styles.inputLabel}>LỜI & HỢP ÂM (DÙNG [C], [Am], [G7]...)</Text>
              <TextInput
                value={newBody}
                onChangeText={setNewBody}
                multiline
                numberOfLines={8}
                style={[styles.textField, { height: 150, textAlignVertical: 'top', fontFamily: FONTS.mono, fontSize: 12 }]}
              />
            </ScrollView>
            <HardwarePress
              onPress={handleAddSong}
              style={{ marginTop: 12 }}
              innerStyle={{ backgroundColor: COLORS.ink, paddingVertical: 13, alignItems: 'center' }}
            >
              <Text style={{ fontFamily: FONTS.monoBold, fontSize: 12, color: COLORS.volt, letterSpacing: 1 }}>
                LƯU VÀO KHO HỢP ÂM
              </Text>
            </HardwarePress>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ChordDetailModal({
  symbol,
  onClose,
}: {
  symbol: string | null;
  onClose: () => void;
}) {
  if (!symbol) return null;
  const voicing = getChordVoicing(symbol);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.chordModalCard} onPress={() => {}}>
          <View style={styles.modalHead}>
            <View>
              <Text style={styles.chordModalSym}>{voicing.symbol}</Text>
              <Text style={styles.chordModalSub}>{voicing.nameVi}</Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={COLORS.ink} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginVertical: 12 }}>
            <ChordDiagram voicing={voicing} instrument="guitar" width={132} />
            <ChordDiagram voicing={voicing} instrument="ukulele" width={118} />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <HardwarePress
              shadowOffset={2}
              style={{ flex: 1 }}
              onPress={() => ToneDSP.playChord(getChordMidis(symbol, 'guitar'), 'guitar', 34, 1.6, 0.85)}
              innerStyle={[styles.strumBtn, { backgroundColor: COLORS.signal }]}
            >
              <Text style={[styles.strumBtnText, { color: COLORS.white }]}>QUẠT GUITAR</Text>
            </HardwarePress>
            <HardwarePress
              shadowOffset={2}
              style={{ flex: 1 }}
              onPress={() => ToneDSP.playChord(getChordMidis(symbol, 'ukulele'), 'ukulele', 30, 1.4, 0.85)}
              innerStyle={[styles.strumBtn, { backgroundColor: COLORS.cobalt }]}
            >
              <Text style={[styles.strumBtnText, { color: COLORS.white }]}>QUẠT UKU</Text>
            </HardwarePress>
            <HardwarePress
              shadowOffset={2}
              style={{ flex: 1 }}
              onPress={() => ToneDSP.playChord(getChordMidis(symbol, 'piano'), 'piano', 10, 1.4, 0.8)}
              innerStyle={[styles.strumBtn, { backgroundColor: COLORS.volt }]}
            >
              <Text style={styles.strumBtnText}>PIANO</Text>
            </HardwarePress>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.volt,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  addBtnText: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: COLORS.ink, letterSpacing: 0.6 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontFamily: FONTS.medium, fontSize: 13, color: COLORS.ink, padding: 0 },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
  },
  tagChipActive: { backgroundColor: COLORS.ink },
  tagChipText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink, letterSpacing: 0.6 },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
  },
  keyBox: {
    width: 44,
    height: 44,
    backgroundColor: COLORS.ink,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBoxText: { fontFamily: FONTS.display, fontSize: 16, color: COLORS.volt },
  songTitle: { fontFamily: FONTS.bold, fontSize: 14.5, color: COLORS.ink },
  songMeta: { fontFamily: FONTS.mono, fontSize: 10, color: COLORS.inkMuted, marginTop: 2 },
  emptyText: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.inkMuted, lineHeight: 20 },
  disclaimer: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.inkMuted,
    lineHeight: 15,
    marginTop: 14,
  },
  readerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: BORDER.heavy,
    borderBottomColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceAlt,
  },
  readerTitle: { fontFamily: FONTS.display, fontSize: 16, color: COLORS.ink },
  readerMeta: { fontFamily: FONTS.mono, fontSize: 9.5, color: COLORS.inkMuted },
  iconAction: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderBottomWidth: BORDER.width,
    borderBottomColor: COLORS.ink,
    flexWrap: 'wrap',
  },
  controlGroup: { alignItems: 'flex-start', gap: 2 },
  controlLabel: { fontFamily: FONTS.monoBold, fontSize: 8.5, color: COLORS.inkMuted },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
  },
  stepBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  stepText: { fontFamily: FONTS.monoBold, fontSize: 13, color: COLORS.ink },
  stepVal: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.ink, minWidth: 22, textAlign: 'center' },
  miniToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    marginLeft: 'auto',
  },
  miniToggleText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink },
  speedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.ink,
  },
  speedLabel: { fontFamily: FONTS.monoBold, fontSize: 9, color: COLORS.bg, marginRight: 4 },
  speedChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 2,
    backgroundColor: '#2E2E2A',
  },
  speedChipText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink },
  chordBadgeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.volt,
  },
  chordBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.ink },
  chordLineWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
    alignItems: 'flex-end',
  },
  segmentCol: {
    alignItems: 'flex-start',
  },
  inlineChord: {
    fontFamily: FONTS.monoBold,
    color: COLORS.signal,
    marginRight: 4,
    marginBottom: 1,
  },
  inlineLyric: {
    fontFamily: FONTS.medium,
    color: COLORS.ink,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,17,17,0.62)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.heavy,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radius,
    padding: 16,
  },
  chordModalCard: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.heavy,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radius,
    padding: 16,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  chordModalSym: { fontFamily: FONTS.displayBlack, fontSize: 30, color: COLORS.ink },
  chordModalSub: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.inkMuted },
  strumBtn: { paddingVertical: 10, alignItems: 'center' },
  strumBtnText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink, letterSpacing: 0.5 },
  inputLabel: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.inkMuted, marginTop: 10, marginBottom: 4 },
  textField: {
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.ink,
  },
});
