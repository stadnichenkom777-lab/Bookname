import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Theme } from '../theme/AppTheme';
import { Book, useLibrary } from '../contexts/LibraryContext';
import { ReaderPageData, getSpiceStatus, loadReaderPages, toDisplayUri } from '../utils/bookFiles';

export default function ReaderPage({ route, navigation }: any) {
  const { bookId, startPage } = route?.params || {};
  const { books, loaded, recordHistory } = useLibrary();
  const insets = useSafeAreaInsets();

  const [pages, setPages] = useState<ReaderPageData[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [pageSrc, setPageSrc] = useState<string | null>(null);

  const indexRef = useRef(0);
  const pagesRef = useRef<ReaderPageData[]>([]);
  const bookRef = useRef<Book | undefined>(undefined);
  const missingRef = useRef<number[]>([]);
  const slideValue = useRef(new Animated.Value(0)).current;
  const voiceRef = useRef<any>(null);
  const bgRef = useRef<any>(null);
  const hintTimer = useRef<any>(null);
  const saveRef = useRef<() => void>(() => {});
  const goNextRef = useRef<() => void>(() => {});
  const goPrevRef = useRef<() => void>(() => {});

  const showHint = (text: string, ms = 2400) => {
    setHint(text);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), ms);
  };

  const stopAudio = () => {
    const v = voiceRef.current;
    const b = bgRef.current;
    voiceRef.current = null;
    bgRef.current = null;
    try {
      v?.pause?.();
      v?.remove?.();
    } catch {
      /* ignore */
    }
    try {
      b?.pause?.();
      b?.remove?.();
    } catch {
      /* ignore */
    }
  };

  // Load the book pages from the stored CBZ folder (or the sample cover).
  useEffect(() => {
    if (!loaded) return undefined;
    let active = true;
    (async () => {
      const book = books.find((b) => b.id === bookId);
      bookRef.current = book;
      if (!book) {
        setError('Книга не найдена. Возможно, коллекция была удалена.');
        setStatus('error');
        return;
      }
      if (active) setTitle(book.title);

      let list: ReaderPageData[] = [];
      if (book.kind === 'sample') {
        list = book.coverUri ? [{ file: 'cover', uri: book.coverUri }] : [];
      } else {
        list = await loadReaderPages(book.id);
        const spice = await getSpiceStatus(book.id);
        if (active) missingRef.current = spice.missing;
      }
      if (!active) return;
      if (!list.length) {
        setError(
          book.kind === 'sample'
            ? 'У этой книги нет страниц.'
            : 'В папке BookBz нет страниц. Добавьте файлы PNG или JPG в разделе «Добавить книгу».'
        );
        setStatus('error');
        return;
      }
      pagesRef.current = list;
      const requested = Number(startPage) || 1;
      const sp = Math.min(Math.max(1, requested), list.length);
      indexRef.current = sp - 1;
      setPages(list);
      setIndex(sp - 1);
      setStatus('ready');
      showHint('Листайте слева направо — следующая страница', 3200);
    })();
    return () => {
      active = false;
    };
  }, [loaded, bookId]);

  // Sound mode: play even when the phone is on silent.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    return () => {
      stopAudio();
      if (hintTimer.current) clearTimeout(hintTimer.current);
    };
  }, []);

  // Per-page audio: WAV voice + looping MP3 background, started automatically.
  useEffect(() => {
    if (status !== 'ready') return undefined;
    const page = pages[index];
    if (page) {
      try {
        if (page.voiceUri) {
          const voice = createAudioPlayer({ uri: page.voiceUri });
          voiceRef.current = voice;
          voice.play();
        }
        if (page.bgUri) {
          const bg = createAudioPlayer({ uri: page.bgUri });
          bg.loop = true;
          bg.volume = 0.4;
          bgRef.current = bg;
          bg.play();
        }
      } catch {
        /* audio is optional for a page */
      }
    }
    return () => {
      stopAudio();
    };
  }, [index, pages, status]);

  useEffect(() => {
    const cur = pages[index];
    if (!cur?.uri) {
      setPageSrc(null);
      return undefined;
    }
    let active = true;
    if (Platform.OS !== 'web') setPageSrc(cur.uri);
    toDisplayUri(cur.uri, cur.file).then((u) => {
      if (active) setPageSrc(u);
    });
    return () => {
      active = false;
    };
  }, [index, pages]);

  const saveHistory = () => {
    const book = bookRef.current;
    const list = pagesRef.current;
    if (!book || !list.length) return;
    const pageNum = Math.min(Math.max(1, indexRef.current + 1), list.length);
    recordHistory({
      bookId: book.id,
      title: book.title,
      coverUri: book.coverUri,
      page: pageNum,
      totalPages: list.length,
    });
  };
  saveRef.current = saveHistory;

  // Save reading progress when the reader is closed (back button or navigation).
  useEffect(() => {
    return () => {
      saveRef.current();
    };
  }, []);

  const askDfcbz = () => {
    Alert.alert(
      'Не хватает страниц',
      'В списке spice.txt страниц больше, чем в книге. Добавьте дополнение DFCBZ, чтобы прочитать продолжение.',
      [
        { text: 'Позже', style: 'cancel' },
        {
          text: 'Добавить DFCBZ',
          onPress: () => {
            saveRef.current();
            navigation.navigate('Tabs', {
              screen: 'ExportImport',
              params: { bookId, dfcbzTs: Date.now() },
            });
          },
        },
      ]
    );
  };

  const goNext = () => {
    const list = pagesRef.current;
    if (indexRef.current >= list.length - 1) {
      if (missingRef.current.length) askDfcbz();
      else showHint('Это последняя страница');
      return;
    }
    const next = indexRef.current + 1;
    indexRef.current = next;
    setHint(null);
    slideValue.setValue(-300);
    setIndex(next);
    Animated.timing(slideValue, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  };
  goNextRef.current = goNext;

  const goPrev = () => {
    if (indexRef.current <= 0) {
      showHint('Листайте слева направо, чтобы открыть следующую страницу');
      return;
    }
    const prev = indexRef.current - 1;
    indexRef.current = prev;
    slideValue.setValue(300);
    setIndex(prev);
    Animated.timing(slideValue, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  };
  goPrevRef.current = goPrev;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onPanResponderRelease: (_evt, g) => {
        if (g.dx > 45 || g.vx > 0.35) goNextRef.current();
        else if (g.dx < -45 || g.vx < -0.35) goPrevRef.current();
      },
    })
  ).current;

  const goBackNow = () => {
    if (navigation.canGoBack?.()) navigation.goBack();
    else navigation.navigate('Tabs');
  };

  const handleExit = () => {
    saveRef.current();
    const list = pagesRef.current;
    const atEnd = list.length > 0 && indexRef.current >= list.length - 1;
    if (missingRef.current.length && atEnd) {
      Alert.alert(
        'Добавить дополнение DFCBZ?',
        'Вы дочитали до конца, но в spice.txt страниц больше, чем в книге. Добавьте дополнение DFCBZ, чтобы продолжить чтение.',
        [
          { text: 'Закрыть', style: 'cancel', onPress: goBackNow },
          {
            text: 'Добавить DFCBZ',
            onPress: () => {
              goBackNow();
              navigation.navigate('Tabs', {
                screen: 'ExportImport',
                params: { bookId, dfcbzTs: Date.now() },
              });
            },
          },
        ]
      );
      return;
    }
    goBackNow();
  };

  if (status === 'loading') {
    return (
      <View style={styles.root}>
        <View style={styles.center}>
          <ActivityIndicator color={Theme.colors.secondary} />
          <Text style={styles.loadingText}>Открываем книгу…</Text>
        </View>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.root}>
        <View style={[styles.center, { paddingTop: insets.top }]}>
          <Ionicons name="book-outline" size={52} color={Theme.colors.secondary} />
          <Text style={styles.errorTitle}>Не удалось открыть книгу</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.errorBtn} activeOpacity={0.85} onPress={handleExit}>
            <Text style={styles.errorBtnText}>Назад</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const current = pages[index];
  const total = pages.length;
  const hasAudio = !!(current?.voiceUri || current?.bgUri);
  const progress = total > 0 ? ((index + 1) / total) * 100 : 0;

  return (
    <View style={styles.root}>
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slideValue }] }]}>
          {current ? (
            <Image
              source={{ uri: pageSrc || current.uri }}
              contentFit="contain"
              style={StyleSheet.absoluteFill}
              transition={120}
              cachePolicy="memory-disk"
            />
          ) : null}
        </Animated.View>
      </View>

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          activeOpacity={0.7}
          onPress={handleExit}
          accessibilityRole="button"
          accessibilityLabel="Выйти из чтения"
        >
          <Ionicons name="chevron-back" size={26} color={Theme.colors.white} />
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.bookTitle} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
        </View>
        <View style={styles.topRight}>
          <Ionicons
            name={hasAudio ? 'volume-high' : 'volume-mute-outline'}
            size={16}
            color={hasAudio ? Theme.colors.secondary : Theme.colors.textMuted}
          />
          <Text style={styles.pageLabel}>
            {index + 1} / {total}
          </Text>
        </View>
      </View>

      {hint ? (
        <View style={[styles.hintWrap, { bottom: insets.bottom + 84 }]} pointerEvents="none">
          <Text style={styles.hintText}>{hint}</Text>
        </View>
      ) : null}

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 10 }]}>
        <TouchableOpacity
          style={[styles.navBtn, index >= total - 1 ? styles.navBtnDisabled : null]}
          activeOpacity={0.7}
          onPress={goNext}
          disabled={index >= total - 1}
          accessibilityRole="button"
          accessibilityLabel="Следующая страница"
        >
          <Ionicons name="chevron-back" size={22} color={Theme.colors.white} />
          <Text style={styles.navText}>Далее</Text>
        </TouchableOpacity>
        <Text style={styles.readingDir}>справа налево</Text>
        <TouchableOpacity
          style={[styles.navBtn, index <= 0 ? styles.navBtnDisabled : null]}
          activeOpacity={0.7}
          onPress={goPrev}
          disabled={index <= 0}
          accessibilityRole="button"
          accessibilityLabel="Предыдущая страница"
        >
          <Text style={styles.navText}>Назад</Text>
          <Ionicons name="chevron-forward" size={22} color={Theme.colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.colors.black },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  loadingText: { color: Theme.colors.white, fontSize: 14, opacity: 0.85 },
  errorTitle: {
    color: Theme.colors.white,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 6,
  },
  errorText: {
    color: Theme.colors.white,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    opacity: 0.8,
  },
  errorBtn: {
    marginTop: 10,
    height: 48,
    paddingHorizontal: 32,
    borderRadius: 8,
    backgroundColor: Theme.colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBtnText: { color: Theme.colors.primary, fontSize: 15, fontWeight: '700' },

  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    backgroundColor: Theme.colors.overlay,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: { flex: 1, paddingHorizontal: 4 },
  bookTitle: { color: Theme.colors.white, fontSize: 14, fontWeight: '600', marginBottom: 7 },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: Theme.colors.white + '40',
    overflow: 'hidden',
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
    backgroundColor: Theme.colors.secondary,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 8,
    paddingRight: 6,
    minHeight: 44,
  },
  pageLabel: { color: Theme.colors.white, fontSize: 13, fontWeight: '600' },

  hintWrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  hintText: {
    color: Theme.colors.white,
    fontSize: 13,
    textAlign: 'center',
    backgroundColor: Theme.colors.overlay,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: Theme.colors.overlay,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  navBtnDisabled: { opacity: 0.3 },
  navText: { color: Theme.colors.white, fontSize: 14, fontWeight: '600' },
  readingDir: { color: Theme.colors.white, fontSize: 11, opacity: 0.6 },
});
