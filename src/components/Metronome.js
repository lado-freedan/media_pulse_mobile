import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useAudioPlayer } from 'expo-audio';

// Generate a crisp synthesized click WAV in memory
function createClickWavUri(freq = 1000, durationMs = 35, volume = 0.7) {
  const sampleRate = 22050;
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.exp(-t * 95);
    const sample = Math.sin(2 * Math.PI * freq * t) * envelope * volume;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let base64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    base64 +=
      chars[(n >> 18) & 63] +
      chars[(n >> 12) & 63] +
      (i + 1 < bytes.length ? chars[(n >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? chars[n & 63] : '=');
  }

  return `data:audio/wav;base64,${base64}`;
}

const HIGH_CLICK_URI = createClickWavUri(1320, 40, 0.85);
const LOW_CLICK_URI = createClickWavUri(880, 35, 0.65);

export default function Metronome({ externalBpm }) {
  const [bpm, setBpm] = useState(120);
  const [isPlaying, setIsPlaying] = useState(false);
  const [beat, setBeat] = useState(0); // 1..4
  const tapTimesRef = useRef([]);

  const highPlayer = useAudioPlayer(HIGH_CLICK_URI);
  const lowPlayer = useAudioPlayer(LOW_CLICK_URI);

  useEffect(() => {
    if (externalBpm && Number(externalBpm) >= 40 && Number(externalBpm) <= 260) {
      setBpm(Math.round(Number(externalBpm)));
    }
  }, [externalBpm]);

  const playTick = (currentBeat) => {
    try {
      const player = currentBeat === 1 ? highPlayer : lowPlayer;
      if (player) {
        player.seekTo(0);
        player.play();
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (!isPlaying) {
      setBeat(0);
      return;
    }

    let current = 1;
    setBeat(1);
    playTick(1);

    const intervalMs = Math.round(60000 / bpm);
    const timer = setInterval(() => {
      current = current >= 4 ? 1 : current + 1;
      setBeat(current);
      playTick(current);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, bpm]);

  const adjustBpm = (delta) => {
    setBpm((prev) => Math.max(40, Math.min(260, prev + delta)));
  };

  const handleTapTempo = () => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      const intervals = [];
      for (let i = 1; i < recent.length; i++) {
        intervals.push(recent[i] - recent[i - 1]);
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const calculated = Math.round(60000 / avgMs);
      setBpm(Math.max(40, Math.min(260, calculated)));
    }
  };

  return (
    <View style={styles.card}>
        <View style={styles.topRow}>
            <Text style={styles.title}>Studio Metronome</Text>
            {externalBpm ? (
            <Text style={styles.syncTag}>Synced: {Math.round(externalBpm)} BPM</Text>
            ) : null}
        </View>

      {/* 4-Beat Visual Indicator */}
      <View style={styles.beatsRow}>
        {[1, 2, 3, 4].map((num) => {
          const active = beat === num;
          const isAccent = num === 1;
          return (
            <View
              key={num}
              style={[
                styles.beatDot,
                active && (isAccent ? styles.beatAccentActive : styles.beatActive),
              ]}
            >
              <Text style={[styles.beatNum, active && styles.beatNumActive]}>{num}</Text>
            </View>
          );
        })}
      </View>

      {/* BPM Controls */}
      <View style={styles.bpmRow}>
        <TouchableOpacity style={styles.stepBtn} onPress={() => adjustBpm(-5)}>
          <Text style={styles.stepText}>-5</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.stepBtn} onPress={() => adjustBpm(-1)}>
          <Text style={styles.stepText}>-1</Text>
        </TouchableOpacity>

        <View style={styles.bpmDisplay}>
          <Text style={styles.bpmValue}>{bpm}</Text>
          <Text style={styles.bpmLabel}>BPM</Text>
        </View>

        <TouchableOpacity style={styles.stepBtn} onPress={() => adjustBpm(1)}>
          <Text style={styles.stepText}>+1</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.stepBtn} onPress={() => adjustBpm(5)}>
          <Text style={styles.stepText}>+5</Text>
        </TouchableOpacity>
      </View>

      {/* Start/Stop & Tap Tempo */}
      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={[styles.playBtn, isPlaying && styles.stopBtn]}
          onPress={() => setIsPlaying((prev) => !prev)}
        >
          <Text style={styles.playText}>{isPlaying ? 'Stop' : 'Start'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tapBtn} onPress={handleTapTempo}>
          <Text style={styles.tapText}>Tap Tempo</Text>
        </TouchableOpacity>
      </View>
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
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: 'bold',
  },
  syncTag: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '600',
  },
  beatsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 14,
  },
  beatDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  beatActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
  },
  beatAccentActive: {
    backgroundColor: '#f59e0b',
    borderColor: '#fbbf24',
  },
  beatNum: {
    color: '#64748b',
    fontWeight: 'bold',
    fontSize: 14,
  },
  beatNumActive: {
    color: '#0f172a',
  },
  bpmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  stepBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  stepText: {
    color: '#f8fafc',
    fontWeight: 'bold',
    fontSize: 13,
  },
  bpmDisplay: {
    alignItems: 'center',
    minWidth: 70,
  },
  bpmValue: {
    color: '#38bdf8',
    fontSize: 26,
    fontWeight: 'bold',
  },
  bpmLabel: {
    color: '#94a3b8',
    fontSize: 11,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  playBtn: {
    flex: 2,
    backgroundColor: '#0284c7',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  stopBtn: {
    backgroundColor: '#dc2626',
  },
  playText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  tapBtn: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#38bdf8',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  tapText: {
    color: '#38bdf8',
    fontWeight: 'bold',
    fontSize: 13,
  },
});