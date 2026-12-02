import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { API_BASE_URL } from '../api/client';

function resolveAudioUrl(rawUrl) {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  const root = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${root}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
}

function formatTime(sec) {
  if (!sec || isNaN(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const STRING_LABELS = [
  { num: 1, name: 'e' },
  { num: 2, name: 'B' },
  { num: 3, name: 'G' },
  { num: 4, name: 'D' },
  { num: 5, name: 'A' },
  { num: 6, name: 'E' },
];

export default function StudioTabPlayer({
  song,
  isPro,
  transpose,
  onTransposeChange,
  onReprocess,
  reprocessing,
  onUpgradePress,
}) {
  const [tabViewMode, setTabViewMode] = useState('ascii'); // 'ascii' | 'cards'
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [barWidth, setBarWidth] = useState(1);
  const tabScrollRef = useRef(null);

  const audioUri = useMemo(() => resolveAudioUrl(song?.audio_file), [song?.audio_file]);
  const player = useAudioPlayer(audioUri);
  const status = useAudioPlayerStatus(player);

  const currentTime = status?.currentTime || 0;
  const duration = status?.duration || song?.duration || 0;
  const isPlaying = Boolean(status?.playing);

  // Reset player when switching songs
  useEffect(() => {
    setPlaybackRate(1.0);
  }, [song?.id]);

  const togglePlayPause = () => {
    if (!player || !audioUri) return;
    if (isPlaying) {
      player.pause();
    } else {
      if (duration > 0 && currentTime >= duration - 0.2) {
        player.seekTo(0);
      }
      player.play();
    }
  };

  const handleSeek = (evt) => {
    if (!player || !duration || barWidth <= 0) return;
    const x = evt.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, x / barWidth));
    player.seekTo(ratio * duration);
  };

  const toggleSpeed = () => {
    if (!player) return;
    const nextRate = playbackRate === 1.0 ? 0.75 : 1.0;
    setPlaybackRate(nextRate);
    try {
      player.setPlaybackRate(nextRate);
    } catch (_) {}
  };

  // Find active chord index based on playback time
  const activeChordIndex = useMemo(() => {
    const chords = song?.chords || [];
    return chords.findIndex(
      (c) => currentTime >= c.start_time && currentTime <= (c.end_time || c.start_time + 2)
    );
  }, [song?.chords, currentTime]);

  // Find active melody note index based on playback time
  const activeNoteIndex = useMemo(() => {
    const notes = song?.melody_notes || [];
    return notes.findIndex(
      (n) => currentTime >= n.start_time && currentTime <= (n.end_time || n.start_time + 0.6)
    );
  }, [song?.melody_notes, currentTime]);

  // Auto-scroll ASCII 6-string tab horizontally to follow playhead
  useEffect(() => {
    if (tabViewMode === 'ascii' && activeNoteIndex >= 0 && tabScrollRef.current) {
      const colWidth = 34;
      const targetX = Math.max(0, activeNoteIndex * colWidth - 90);
      tabScrollRef.current.scrollTo({ x: targetX, animated: true });
    }
  }, [activeNoteIndex, tabViewMode]);

  // Group notes into measures (8 notes per bar) for classic 6-string tab look
  const tabColumns = useMemo(() => {
    const notes = song?.melody_notes || [];
    const chords = song?.chords || [];
    return notes.map((note, idx) => {
      const matchingChord = chords.find(
        (c) => note.start_time >= c.start_time && note.start_time <= (c.end_time || c.start_time + 2)
      );
      const prevNote = idx > 0 ? notes[idx - 1] : null;
      const prevChord = prevNote
        ? chords.find(
            (c) =>
              prevNote.start_time >= c.start_time &&
              prevNote.start_time <= (c.end_time || c.start_time + 2)
          )
        : null;

    const showChordHeader =
        matchingChord && (!prevChord || prevChord.chord_name !== matchingChord.chord_name);

      return {
        ...note,
        index: idx,
        chordHeader: showChordHeader ? matchingChord.chord_name : '',
        isBarEnd: (idx + 1) % 8 === 0,
      };
    });
  }, [song?.melody_notes, song?.chords]);

  if (!song) return null;

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <View style={styles.card}>
      {/* Header & Reprocess */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.songTitle}>{song.title}</Text>
          {song.artist ? <Text style={styles.artistText}>{song.artist}</Text> : null}
        </View>
        {isPro ? (
            <TouchableOpacity
            style={styles.reprocessBtn}
            onPress={onReprocess}
            disabled={reprocessing}
            >
            <Text style={styles.reprocessText}>
                {reprocessing ? 'Working...' : 'Reprocess'}
            </Text>
            </TouchableOpacity>
            ) : null}
      </View>

      {/* Metadata Badges */}
      <View style={styles.badgesRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>BPM: {song.bpm ? Math.round(song.bpm) : '--'}</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Key: {song.musical_key || '--'}</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Status: {song.status}</Text>
        </View>
      </View>

      {song.error_message ? (
        <Text style={{ color: '#f87171', fontSize: 12, marginBottom: 10 }}>
          Error: {song.error_message}
        </Text>
      ) : null}

      {/* Audio Player Bar */}
      {audioUri ? (
        <View style={styles.playerBox}>
          <View style={styles.playerControls}>
            <TouchableOpacity style={styles.playCircle} onPress={togglePlayPause}>
              <Text style={styles.playCircleText}>{isPlaying ? '❚❚' : '▶'}</Text>
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={handleSeek}
                onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
                style={styles.progressTrack}
              >
                <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
              </TouchableOpacity>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
                <Text style={styles.timeText}>{formatTime(duration)}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.speedBtn, playbackRate < 1 && styles.speedBtnActive]}
              onPress={toggleSpeed}
            >
              <Text style={styles.speedText}>{playbackRate}x</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Text style={styles.noAudioNote}>Audio stream unavailable for this track.</Text>
      )}

      {/* Transpose Controls */}
      <View style={styles.transposeRow}>
        <Text style={styles.sectionLabel}>Transpose: {transpose > 0 ? `+${transpose}` : transpose}</Text>
        <View style={styles.transposeBtns}>
          {[-1, 0, 1].map((step) => (
            <TouchableOpacity
              key={step}
              style={[styles.tBtn, transpose === step && styles.tBtnActive]}
              onPress={() => onTransposeChange(step)}
            >
              <Text style={styles.tBtnText}>{step > 0 ? `+${step}` : step}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Chords Timeline */}
      <Text style={styles.sectionHeader}>Chords Timeline</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
        {(song.chords || []).map((chord, idx) => {
          const active = idx === activeChordIndex;
          return (
            <TouchableOpacity
              key={chord.id || idx}
              onPress={() => player && audioUri && player.seekTo(chord.start_time)}
              style={[styles.chordChip, active && styles.chordChipActive]}
            >
              <Text style={[styles.chordName, active && styles.chordNameActive]}>
                {chord.chord_name}
              </Text>
              <Text style={[styles.chordTime, active && styles.chordTimeActive]}>
                {chord.start_time.toFixed(1)}s
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Guitar Tablature Section */}
      <View style={styles.tabHeaderRow}>
        <Text style={styles.sectionHeader}>6-String Guitar Tablature</Text>
        {isPro && (song.melody_notes || []).length > 0 ? (
          <View style={styles.viewToggle}>
            <TouchableOpacity
              style={[styles.toggleOption, tabViewMode === 'ascii' && styles.toggleOptionActive]}
              onPress={() => setTabViewMode('ascii')}
            >
              <Text style={styles.toggleText}>6-String Tab</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleOption, tabViewMode === 'cards' && styles.toggleOptionActive]}
              onPress={() => setTabViewMode('cards')}
            >
              <Text style={styles.toggleText}>Cards</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {!isPro ? (
        <View style={styles.proLockCard}>
          <Text style={styles.proLockTitle}>6-String Guitar Tablature (Pro Feature)</Text>
          <Text style={styles.proLockDesc}>
            Upgrade to Pro to unlock synchronized 6-string guitar tabs, exact fret numbers, and live playback tracking.
          </Text>
          <TouchableOpacity style={styles.upgradeBtn} onPress={onUpgradePress}>
            <Text style={styles.upgradeBtnText}>Upgrade to Pro</Text>
          </TouchableOpacity>
        </View>
      ) : (song.melody_notes || []).length === 0 ? (
        <Text style={styles.emptyText}>No guitar tablature notes detected for this track.</Text>
      ) : tabViewMode === 'ascii' ? (
        /* Classic Ultimate-Guitar Style 6-String ASCII Tab */
        <View style={styles.asciiContainer}>
          {/* Fixed Left String Tuning Labels */}
          <View style={styles.tuningColumn}>
            <Text style={styles.chordHeaderPlaceholder}> </Text>
            {STRING_LABELS.map((s) => (
              <Text key={s.num} style={styles.tuningLabel}>
                {s.name}|
              </Text>
            ))}
          </View>

          {/* Horizontally Scrollable Tab Staff */}
          <ScrollView
            ref={tabScrollRef}
            horizontal
            showsHorizontalScrollIndicator={true}
          >
            <View style={{ flexDirection: 'row' }}>
              {tabColumns.map((col) => {
                const isCurrent = col.index === activeNoteIndex;
                return (
                  <TouchableOpacity
                    key={col.id || col.index}
                    activeOpacity={0.8}
                    onPress={() => player && audioUri && player.seekTo(col.start_time)}
                    style={[styles.tabCol, isCurrent && styles.tabColActive]}
                  >
                    {/* Chord Name Above Top String */}
                    <Text style={styles.tabChordAbove} numberOfLines={1}>
                      {col.chordHeader || ' '}
                    </Text>

                    {/* 6 Strings */}
                    {STRING_LABELS.map((s) => {
                      const hasFret = Number(col.string_number) === s.num;
                      const fretStr = hasFret ? String(col.fret_number) : '--';
                      const padded =
                        fretStr.length === 1 ? `-${fretStr}-` : `${fretStr}-`;
                      return (
                        <Text
                          key={s.num}
                          style={[
                            styles.tabStringCell,
                            hasFret && styles.tabFretHighlight,
                            isCurrent && hasFret && styles.tabFretCurrent,
                        ]}
                        >
                          {hasFret ? padded : '---'}
                          {col.isBarEnd ? '|' : ''}
                        </Text>
                      );
                    })}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : (
        /* Cards View */
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
          {(song.melody_notes || []).map((note, idx) => {
            const active = idx === activeNoteIndex;
            return (
              <TouchableOpacity
                key={note.id || idx}
                onPress={() => player && audioUri && player.seekTo(note.start_time)}
                style={[styles.noteChip, active && styles.noteChipActive]}
              >
                <Text style={[styles.noteName, active && styles.chordNameActive]}>
                  {note.note_name}
                </Text>
                <Text style={styles.noteFret}>
                  S{note.string_number} : F{note.fret_number}
                </Text>
                <Text style={styles.chordTime}>{note.start_time.toFixed(1)}s</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  songTitle: {
    color: '#f8fafc',
    fontSize: 19,
    fontWeight: 'bold',
  },
  artistText: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 2,
  },
  reprocessBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  reprocessText: {
    color: '#38bdf8',
    fontWeight: '600',
    fontSize: 12,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  badge: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  badgeText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '600',
  },
  playerBox: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  playerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0284c7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playCircleText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#334155',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#38bdf8',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: '#94a3b8',
    fontSize: 11,
  },
  speedBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  speedBtnActive: {
    borderColor: '#f59e0b',
    backgroundColor: '#451a03',
  },
  speedText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 'bold',
  },
  noAudioNote: {
    color: '#64748b',
    fontSize: 12,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  transposeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionLabel: {
    color: '#cbd5e1',
    fontSize: 13,
  },
  transposeBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  tBtn: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  tBtnActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
  },
  tBtnText: {
    color: '#f8fafc',
    fontWeight: 'bold',
    fontSize: 12,
  },
  sectionHeader: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  horizontalScroll: {
    marginBottom: 14,
  },
  chordChip: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
    alignItems: 'center',
    minWidth: 58,
  },
  chordChipActive: {
    backgroundColor: '#0284c7',
    borderColor: '#7dd3fc',
  },
  chordName: {
    color: '#38bdf8',
    fontWeight: 'bold',
    fontSize: 15,
  },
  chordNameActive: {
    color: '#ffffff',
  },
  chordTime: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
  },
  chordTimeActive: {
    color: '#e0f2fe',
  },
  tabHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: '#334155',
  },
  toggleOption: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  toggleOptionActive: {
    backgroundColor: '#0284c7',
  },
  toggleText: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '600',
  },
  asciiContainer: {
    flexDirection: 'row',
    backgroundColor: '#0b1120',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  tuningColumn: {
    paddingRight: 4,
    borderRightWidth: 1,
    borderRightColor: '#334155',
  },
  chordHeaderPlaceholder: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
  tuningLabel: {
    color: '#38bdf8',
    fontFamily: 'monospace',
    fontSize: 13,
    lineHeight: 20,
    fontWeight: 'bold',
  },
  tabCol: {
    paddingHorizontal: 1,
    borderRadius: 4,
  },
  tabColActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
  },
  tabChordAbove: {
    color: '#fbbf24',
    fontFamily: 'monospace',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  tabStringCell: {
    color: '#475569',
    fontFamily: 'monospace',
    fontSize: 13,
    lineHeight: 20,
  },
  tabFretHighlight: {
    color: '#f8fafc',
    fontWeight: 'bold',
  },
  tabFretCurrent: {
    color: '#fbbf24',
    fontWeight: 'bold',
  },
  noteChip: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 8,
    alignItems: 'center',
    minWidth: 68,
  },
  noteChipActive: {
    backgroundColor: '#0284c7',
    borderColor: '#7dd3fc',
  },
  noteName: {
    color: '#f8fafc',
    fontWeight: 'bold',
    fontSize: 14,
  },
  noteFret: {
    color: '#38bdf8',
    fontSize: 11,
    marginTop: 2,
  },
  proLockCard: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  proLockTitle: {
    color: '#fbbf24',
    fontWeight: 'bold',
    fontSize: 15,
    marginBottom: 6,
  },
  proLockDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  upgradeBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },
  upgradeBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 13,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 12,
    fontStyle: 'italic',
  },
});