import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import Metronome from '../components/Metronome';

export default function DashboardScreen({ onLogout }) {
  const [profile, setProfile] = useState(null);
  const [songs, setSongs] = useState([]);
  const [selectedSong, setSelectedSong] = useState(null);
  const [transpose, setTranspose] = useState(0);
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [meRes, songsRes] = await Promise.all([
        apiClient.get('/auth/me/'),
        apiClient.get('/media/songs'),
      ]);
      setProfile(meRes.data);
      const list = Array.isArray(songsRes.data)
        ? songsRes.data
        : songsRes.data.results || [];
      setSongs(list);
    } catch (err) {
      if (err.response?.status === 401) {
        handleLogout();
      }
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    if (selectedSong) {
      await fetchSongDetail(selectedSong.id, transpose);
    }
    setRefreshing(false);
  };

  const handleLogout = async () => {
    await AsyncStorage.multiRemove(['access_token', 'refresh_token']);
    onLogout();
  };

  const handleYoutubeSubmit = async () => {
    if (!title.trim() || !sourceUrl.trim()) {
      Alert.alert('Notice', 'Please enter both track title and YouTube URL.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/media/songs/', {
        title: title.trim(),
        source_url: sourceUrl.trim(),
      });
      setTitle('');
      setSourceUrl('');
      Alert.alert('Queued', 'Track queued for analysis. Pull down to refresh shortly.');
      await loadData();
      if (res.data?.id) {
        await fetchSongDetail(res.data.id, 0);
      }
    } catch (err) {
        const detail = err.response?.data
            ? JSON.stringify(err.response.data)
            : err.message;
        Alert.alert('Validation Error', detail);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;
      const file = result.assets[0];
      const trackTitle = title.trim() || file.name?.replace(/\.[^/.]+$/, '') || 'Uploaded Track';

      const formData = new FormData();
      formData.append('title', trackTitle);
      formData.append('audio_file', {
        uri: file.uri,
        name: file.name || 'track.mp3',
        type: file.mimeType || 'audio/mpeg',
      });

      setSubmitting(true);
      const res = await apiClient.post('/media/songs/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      Alert.alert('Uploaded', 'Audio file queued for analysis.');
      await loadData();
      if (res.data?.id) {
        await fetchSongDetail(res.data.id, 0);
      }
    } catch (err) {
      const detail = err.response?.data
        ? JSON.stringify(err.response.data)
        : err.message;
      Alert.alert('Error', detail);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReprocess = async (songId) => {
    try {
        const res = await apiClient.post(`/media/songs/${songId}/reprocess/`);
        Alert.alert('Reprocessing', res.data?.message || 'Song queued for reprocessing.');
        await fetchSongDetail(songId, transpose);
        await loadData();
    }   catch (err) {
        const detail= err.response?.data?.detail || 'Could not reprocess song.';
        Alert.alert('Error', detail);
    }
  };

  const fetchSongDetail = async (songId, shift = 0) => {
    try {
      const res = await apiClient.get(`/media/songs/${songId}/?transpose=${shift}`);
      setSelectedSong(res.data);
      setTranspose(shift);
    } catch (err) {
      Alert.alert('Error', 'Could not fetch track details.');
    }
  };

  const renderGuitarTab = (notes) => {
    if (!profile?.is_pro) {
      return (
        <View style={styles.lockedBox}>
          <Text style={styles.lockedTitle}>6-String Guitar Tablature (Pro Feature)</Text>
          <Text style={styles.lockedDesc}>
            Upgrade to Pro to unlock extracted melody notes, guitar strings, and exact fret positions.
          </Text>
          <TouchableOpacity
            style={styles.proButton}
            onPress={() =>
              Alert.alert(
                'Upgrade to Pro',
                'This button will connect to Google Play / Stripe billing in the next step.'
              )
            }
          >
            <Text style={styles.proButtonText}>Upgrade to Pro</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (!notes || notes.length === 0) {
      return <Text style={styles.muted}>No melody notes extracted for this track.</Text>;
    }

    return (
      <View style={styles.tabContainer}>
        <Text style={styles.sectionTitle}>Guitar Tablature (String / Fret / Note):</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.tabRow}>
            {notes.slice(0, 50).map((n, idx) => (
              <View key={idx} style={styles.noteChip}>
                <Text style={styles.noteText}>{n.note_name}</Text>
                <Text style={styles.fretText}>
                  S{n.string_number} : F{n.fret_number}
                </Text>
                <Text style={styles.timeText}>{Number(n.start_time).toFixed(1)}s</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Header & Subscription Status */}
      <View style={styles.header}>
        <View>
          <Text style={styles.welcome}>Welcome, {profile?.username || 'Musician'}</Text>
          <Text style={styles.planBadge}>
            Plan: {profile?.is_pro ? 'PRO Unlimited' : `FREE (${profile?.daily_usage ?? 0}/${profile?.daily_limit ?? 2} today)`}
          </Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* New Analysis Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Analyze New Track</Text>
        <TextInput
          style={styles.input}
          placeholder="Track Title (e.g. Toxicity)..."
          placeholderTextColor="#64748b"
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={styles.input}
          placeholder="Paste YouTube URL here..."
          placeholderTextColor="#64748b"
          value={sourceUrl}
          onChangeText={setSourceUrl}
          autoCapitalize="none"
        />
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.primaryBtn, { flex: 1, marginRight: 8 }]}
            onPress={handleYoutubeSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>Analyze YouTube</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, { flex: 1 }]}
            onPress={handleFileUpload}
            disabled={submitting}
          >
            <Text style={styles.btnText}>Upload Audio</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Studio Metronome */}
      <Metronome externalBpm={selectedSong?.bpm} />

      {/* Selected Song Analysis */}
      {selectedSong && (
        <View style={styles.card}>
            <View style={styles.songHeaderRow}>
                <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0}]} numberOfLines={1}>
                    {selectedSong.title || `Track #${selectedSong.id}`}
                </Text>
                {profile?.is_pro && (
                    <TouchableOpacity
                        style={styles.reprocessBtn}
                        onPress={() => handleReprocess(selectedSong.id)}
                    >
                        <Text style={styles.reprocessText}>Reprocess</Text>
                    </TouchableOpacity>
                )}
            </View>
            {selectedSong.error_message ? (
                <Text style={styles.errorText}>Error: {selectedSong.error_message}</Text>
            ) : null}
          <View style={styles.metaRow}>
            <Text style={styles.metaPill}>BPM: {selectedSong.bpm ? Math.round(selectedSong.bpm) : '-'}</Text>
            <Text style={styles.metaPill}>Key: {selectedSong.musical_key || '-'}</Text>
            <Text style={styles.metaPill}>Status: {selectedSong.status}</Text>
          </View>

          {/* Transpose Controls */}
          <View style={styles.transposeRow}>
            <Text style={styles.muted}>Transpose: {transpose > 0 ? `+${transpose}` : transpose}</Text>
            <View style={{ flexDirection: 'row' }}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => fetchSongDetail(selectedSong.id, transpose - 1)}
              >
                <Text style={styles.btnText}>-1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => fetchSongDetail(selectedSong.id, 0)}
              >
                <Text style={styles.btnText}>0</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => fetchSongDetail(selectedSong.id, transpose + 1)}
              >
                <Text style={styles.btnText}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Chords Timeline */}
          <Text style={styles.sectionTitle}>Chords Timeline:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            {(selectedSong.chords || []).map((c, idx) => (
              <View key={idx} style={styles.chordBadge}>
                <Text style={styles.chordName}>{c.chord_name}</Text>
                <Text style={styles.timeText}>{Number(c.start_time).toFixed(1)}s</Text>
              </View>
            ))}
          </ScrollView>

          {/* Guitar Tablature */}
          {renderGuitarTab(selectedSong.melody_notes)}
        </View>
      )}

      {/* Songs List */}
      <Text style={styles.listHeading}>Analysis History (Pull down to refresh)</Text>
      {songs.map((item) => (
        <TouchableOpacity
          key={item.id}
          style={styles.songItem}
          onPress={() => fetchSongDetail(item.id, 0)}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.songTitle} numberOfLines={1}>
              {item.title || item.source_url || `Audio #${item.id}`}
            </Text>
            <Text style={styles.muted}>
              {item.status} {item.bpm ? `• ${Math.round(item.bpm)} BPM` : ''} {item.musical_key ? `• ${item.musical_key}` : ''}
            </Text>
          </View>
          <Text style={styles.viewLink}>View →</Text>
        </TouchableOpacity>
      ))}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 16, paddingTop: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  welcome: { color: '#f8fafc', fontSize: 20, fontWeight: 'bold' },
  planBadge: { color: '#38bdf8', fontSize: 13, marginTop: 4, fontWeight: '600' },
  logoutBtn: { backgroundColor: '#334155', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  logoutText: { color: '#f8fafc', fontSize: 13 },
  card: { backgroundColor: '#1e293b', borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#334155' },
  cardTitle: { color: '#f8fafc', fontSize: 17, fontWeight: 'bold', marginBottom: 12 },
  songHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  reprocessBtn: { backgroundColor: '#334155', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  reprocessText: { color: '#38bdf8', fontSize: 12, fontWeight: '600' },
  errorText: { color: '#f87171', fontSize: 12, marginBottom: 10 },
  input: { backgroundColor: '#0f172a', color: '#f8fafc', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#334155' },
  actionRow: { flexDirection: 'row' },
  primaryBtn: { backgroundColor: '#0284c7', padding: 13, borderRadius: 10, alignItems: 'center' },
  secondaryBtn: { backgroundColor: '#475569', padding: 13, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  metaPill: { backgroundColor: '#0f172a', color: '#38bdf8', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, fontSize: 13, overflow: 'hidden' },
  transposeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  stepBtn: { backgroundColor: '#334155', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, marginLeft: 6 },
  sectionTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  chordBadge: { backgroundColor: '#0f172a', padding: 10, borderRadius: 10, marginRight: 8, alignItems: 'center', minWidth: 56, borderWidth: 1, borderColor: '#334155' },
  chordName: { color: '#38bdf8', fontWeight: 'bold', fontSize: 15 },
  timeText: { color: '#64748b', fontSize: 11, marginTop: 2 },
  tabContainer: { marginTop: 4 },
  tabRow: { flexDirection: 'row' },
  noteChip: { backgroundColor: '#0f172a', padding: 10, borderRadius: 10, marginRight: 8, alignItems: 'center', borderWidth: 1, borderColor: '#0284c7' },
  noteText: { color: '#f8fafc', fontWeight: 'bold', fontSize: 14 },
  fretText: { color: '#38bdf8', fontSize: 12, marginTop: 2 },
  lockedBox: { backgroundColor: '#0f172a', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#f59e0b', alignItems: 'center' },
  lockedTitle: { color: '#fbbf24', fontWeight: 'bold', fontSize: 15, marginBottom: 6 },
  lockedDesc: { color: '#94a3b8', fontSize: 13, textAlign: 'center', marginBottom: 12 },
  proButton: { backgroundColor: '#f59e0b', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  proButtonText: { color: '#0f172a', fontWeight: 'bold', fontSize: 14 },
  listHeading: { color: '#94a3b8', fontSize: 14, fontWeight: 'bold', marginBottom: 10 },
  songItem: { backgroundColor: '#1e293b', padding: 14, borderRadius: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  songTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '600', marginBottom: 4 },
  muted: { color: '#94a3b8', fontSize: 12 },
  viewLink: { color: '#38bdf8', fontWeight: 'bold', marginLeft: 8 },
});