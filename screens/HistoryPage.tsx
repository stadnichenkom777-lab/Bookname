import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Theme } from '../theme/AppTheme';
import { HistoryEntry, useLibrary } from '../contexts/LibraryContext';
import { toDisplayUri } from '../utils/bookFiles';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;

function formatDate(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type HistoryRowProps = {
  item: HistoryEntry;
  onOpen: () => void;
  onDelete: () => void;
};

function HistoryRow({ item, onOpen, onDelete }: HistoryRowProps) {
  const tx = useRef(new Animated.Value(0)).current;
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;
  const [cover, setCover] = useState<string | undefined>(item.coverUri);
  useEffect(() => {
    let active = true;
    setCover(item.coverUri);
    if (item.coverUri) {
      toDisplayUri(item.coverUri).then((u) => {
        if (active) setCover(u);
      });
    }
    return () => {
      active = false;
    };
  }, [item.coverUri]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onPanResponderMove: (_evt, g) => {
        if (g.dx < 0) tx.setValue(Math.max(g.dx, -130));
        else if (g.dx > 0) tx.setValue(Math.min(g.dx * 0.2, 12));
      },
      onPanResponderRelease: (_evt, g) => {
        if (g.dx < -70) {
          Animated.timing(tx, { toValue: -520, duration: 170, useNativeDriver: true }).start(() => {
            onDeleteRef.current();
          });
        } else {
          Animated.spring(tx, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(tx, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
    })
  ).current;

  return (
    <View style={styles.rowWrap}>
      <View style={styles.deleteUnder}>
        <Ionicons name="trash-outline" size={18} color={Theme.colors.white} />
        <Text style={styles.deleteUnderText}>Удалить</Text>
      </View>
      <Animated.View style={[styles.rowSurface, { transform: [{ translateX: tx }] }]} {...pan.panHandlers}>
        <TouchableOpacity style={styles.rowTap} activeOpacity={0.75} onPress={onOpen}>
          {cover ? (
            <Image source={{ uri: cover }} contentFit="cover" style={styles.thumb} transition={120} />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}>
              <Ionicons name="book-outline" size={22} color={Theme.colors.textMuted} />
            </View>
          )}
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.rowMeta}>
              Страница {item.page} из {item.totalPages}
            </Text>
            <Text style={styles.rowDate}>{formatDate(item.readAt)}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteBtn}
          activeOpacity={0.6}
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Удалить «${item.title}» из истории`}
        >
          <Ionicons name="trash-outline" size={18} color={Theme.colors.textMuted} />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

export default function HistoryPage({ navigation }: any) {
  const { history, removeHistory, loaded } = useLibrary();
  const items = [...history].sort((a, b) => b.readAt - a.readAt);

  const openEntry = (item: HistoryEntry) => {
    navigation.navigate('Reader', { bookId: item.bookId, startPage: item.page });
  };

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={Theme.colors.accent} />
          <Text style={styles.loadingText}>Загрузка истории…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>ЖУРНАЛ ЧТЕНИЯ</Text>
        <Text style={styles.title}>История чтения</Text>
        <Text style={styles.subtitle}>
          Книги, которые вы открывали. Нажмите на строку, чтобы продолжить с сохранённой страницы.
        </Text>

        {items.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="time-outline" size={54} color={Theme.colors.accent} />
            <Text style={styles.emptyTitle}>История пока пуста</Text>
            <Text style={styles.emptyText}>
              Откройте любую книгу из коллекции. Когда вы выйдете из чтения, книга и страница сохранятся здесь.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Collection')}
            >
              <Text style={styles.emptyBtnText}>К коллекции</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.listHead}>
              <Text style={styles.listCount}>
                {items.length} {items.length === 1 ? 'запись' : items.length < 5 ? 'записи' : 'записей'}
              </Text>
              <Text style={styles.listHint}>Смахните строку влево, чтобы удалить</Text>
            </View>
            {items.map((item) => (
              <HistoryRow
                key={item.bookId}
                item={item}
                onOpen={() => openEntry(item)}
                onDelete={() => removeHistory(item.bookId)}
              />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.colors.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { color: Theme.colors.textSecondary, fontSize: 14 },

  kicker: {
    color: Theme.colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 8,
  },
  title: {
    fontFamily: SERIF,
    fontSize: 34,
    lineHeight: 40,
    color: Theme.colors.text,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: Theme.colors.textSecondary,
    marginTop: 8,
    marginBottom: 18,
  },

  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    marginBottom: 14,
    gap: 8,
  },
  listCount: { fontSize: 13, fontWeight: '700', color: Theme.colors.text },
  listHint: { fontSize: 12, color: Theme.colors.textMuted, flexShrink: 1, textAlign: 'right' },

  rowWrap: {
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
    backgroundColor: Theme.colors.danger,
  },
  deleteUnder: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Theme.colors.danger,
  },
  deleteUnderText: { color: Theme.colors.white, fontSize: 14, fontWeight: '700' },
  rowSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
  },
  rowTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 12,
    minHeight: 60,
  },
  thumb: {
    width: 48,
    height: 72,
    borderRadius: 6,
    backgroundColor: Theme.colors.backgroundSecondary,
  },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1 },
  rowTitle: {
    fontFamily: SERIF,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  rowMeta: { fontSize: 13, color: Theme.colors.textSecondary, marginTop: 4, fontWeight: '600' },
  rowDate: { fontSize: 12, color: Theme.colors.textMuted, marginTop: 3 },
  deleteBtn: {
    width: 44,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyWrap: {
    alignItems: 'center',
    paddingTop: 48,
    paddingHorizontal: 12,
    gap: 10,
  },
  emptyTitle: {
    fontFamily: SERIF,
    fontSize: 24,
    color: Theme.colors.text,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 6,
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: 10,
  },
  emptyBtn: {
    height: 50,
    paddingHorizontal: 28,
    borderRadius: 8,
    backgroundColor: Theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: { color: Theme.colors.textInverse, fontSize: 15, fontWeight: '700' },
});
