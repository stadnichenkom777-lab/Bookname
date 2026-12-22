import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Share from 'react-native-share';
import { Theme } from '../theme/AppTheme';
import { Book, useLibrary } from '../contexts/LibraryContext';
import { makeId } from '../utils/id';
import { plural } from '../utils/plural';
import ImportProgressBar from '../components/ImportProgress';
import {
  ImportProgress as ImportProgressState,
  baseName,
  bookBzDir,
  exportBookCbz,
  formatBytes,
  getSpiceStatus,
  importCbzBook,
  importDfcbzArchive,
  importReportText,
  removeBookFolder,
  scanBook,
} from '../utils/bookFiles';
import { ZipError } from '../utils/zip';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;

export default function ExportImportPage({ route, navigation }: any) {
  const { collections, books, createCollection, addBook, updateBook } = useLibrary();

  const [collectionId, setCollectionId] = useState<string>('__new__');
  const [dfcbzBookId, setDfcbzBookId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<ImportProgressState | null>(null);
  const [phaseText, setPhaseText] = useState('');
  const [report, setReport] = useState('');
  const [error, setError] = useState('');
  const [importedBook, setImportedBook] = useState<{ id: string; missing: number[] } | null>(null);

  const localBooks = books.filter((b) => b.kind === 'local');

  const paramBookId = route?.params?.bookId;
  const paramDfcbzTs = route?.params?.dfcbzTs;
  useEffect(() => {
    if (paramBookId && books.some((b) => b.id === paramBookId)) {
      setDfcbzBookId(paramBookId);
    }
  }, [paramBookId, paramDfcbzTs]);

  const pickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return null;
    return res.assets?.[0] || null;
  };

  const handleImportCbz = async () => {
    if (busy) return;
    setError('');
    setReport('');
    setImportedBook(null);
    let file;
    try {
      file = await pickFile();
    } catch {
      setError('Не удалось открыть выбор файла');
      return;
    }
    if (!file) return;
    const fileName = file.name || 'book.cbz';
    const cleanTitle = baseName(fileName).trim() || 'Импортированная книга';
    const id = makeId();
    let added = false;
    setBusy('cbz');
    setProgress({ phase: 'check', current: 0, total: 1 });
    setPhaseText('Проверка целостности CBZ…');
    try {
      let imported;
      try {
        imported = await importCbzBook(id, file.uri, (p) => {
          setProgress(p);
          setPhaseText(
            p.phase === 'check' ? 'Проверка целостности CBZ…' : 'Сохранение книги в офлайн…'
          );
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'NO_PAGES') {
          setError('В архиве не найдено страниц PNG или JPEG');
          return;
        }
        throw err;
      }
      const { result: res, scan, spice } = imported;
      let colId = collectionId;
      if (colId === '__new__') {
        const existing = collections.find(
          (c) => c.name.trim().toLowerCase() === 'импортированные'
        );
        if (existing) {
          colId = existing.id;
        } else {
          const col = createCollection('Импортированные');
          if (!col) throw new Error('collection');
          colId = col.id;
        }
        setCollectionId(colId);
      }
      addBook({
        id,
        title: cleanTitle,
        collectionId: colId,
        pageCount: scan.pageCount,
      });
      added = true;
      updateBook(id, {
        pageCount: scan.pageCount,
        coverUri: scan.cover
          ? bookBzDir(id) + scan.cover
          : scan.pages.length
            ? bookBzDir(id) + scan.pages[0]
            : undefined,
      });
      setReport(`«${cleanTitle}» импортирована. ${importReportText(res, spice)}`);
      setImportedBook({ id, missing: spice.missing });
      if (spice.missing.length) setDfcbzBookId(id);
    } catch (err) {
      if (!added) await removeBookFolder(id);
      setError(
        err instanceof ZipError ? err.message : 'Не удалось импортировать архив CBZ. Попробуйте ещё раз.'
      );
    } finally {
      setBusy(null);
      setProgress(null);
      setPhaseText('');
    }
  };

  const handleImportDfcbz = async () => {
    if (busy) return;
    setError('');
    setReport('');
    if (!dfcbzBookId) {
      setError('Выберите книгу для дополнения DFCBZ');
      return;
    }
    const book = books.find((b) => b.id === dfcbzBookId);
    if (!book) {
      setError('Книга не найдена');
      return;
    }
    let file;
    try {
      file = await pickFile();
    } catch {
      setError('Не удалось открыть выбор файла');
      return;
    }
    if (!file) return;
    const bookId = dfcbzBookId;
    setBusy('dfcbz');
    setProgress({ phase: 'check', current: 0, total: 1 });
    setPhaseText('Проверка целостности DFCBZ…');
    try {
      const r = await importDfcbzArchive(bookId, file.uri, (p) => {
        setProgress(p);
        setPhaseText(
          p.phase === 'check' ? 'Проверка целостности DFCBZ…' : 'Загрузка дополнения в офлайн…'
        );
      });
      const s = await scanBook(bookId);
      updateBook(bookId, {
        pageCount: s.pageCount,
        coverUri: s.cover
          ? bookBzDir(bookId) + s.cover
          : s.pages.length
            ? bookBzDir(bookId) + s.pages[0]
            : book.coverUri,
      });
      const spice = await getSpiceStatus(bookId);
      let text: string;
      if (!r.mergedPages && !r.mergedAudio && !r.mergedMaps) {
        text = 'В архиве DFCBZ не найдено подходящих файлов (PNG, JPG, WAV, MP3, TXT).';
      } else {
        const parts: string[] = [];
        if (r.mergedPages) parts.push(`новых страниц: ${r.mergedPages}`);
        if (r.mergedAudio) parts.push(`аудиофайлов: ${r.mergedAudio}`);
        if (r.mergedMaps) parts.push(`карт: ${r.mergedMaps}`);
        text = `Дополнение DFCBZ влито в книгу «${book.title}» (${parts.join(', ')}).`;
      }
      if (spice.expected.length) {
        if (spice.missing.length) {
          text += ` Всё ещё не хватает страниц: ${spice.missing.join(', ')}.`;
        } else {
          text += ` Все страницы из spice.txt (${spice.expected.length}) на месте.`;
        }
      }
      setReport(text);
      setImportedBook({ id: bookId, missing: spice.missing });
    } catch (err) {
      setError(
        err instanceof ZipError
          ? err.message
          : 'Не удалось импортировать архив DFCBZ. Попробуйте ещё раз.'
      );
    } finally {
      setBusy(null);
      setProgress(null);
      setPhaseText('');
    }
  };

  const handleExport = async (book: Book) => {
    if (busy) return;
    setError('');
    setReport('');
    setBusy(`export-${book.id}`);
    try {
      const out = await exportBookCbz(book.id, book.title);
      setReport(
        `Книга «${book.title}» экспортирована в файл ${out.name} (${formatBytes(out.bytes)}).`
      );
      try {
        await Share.open({
          url: out.uri,
          type: 'application/zip',
          filename: out.name,
          failOnCancel: false,
        });
      } catch {
        /* файл уже сохранён в приложении */
      }
    } catch {
      setError('Не удалось экспортировать книгу. Проверьте, что в книге есть файлы.');
    } finally {
      setBusy(null);
    }
  };

  const openEditor = (bookId?: string) => {
    if (bookId) navigation.navigate('AddBook', { editBookId: bookId, editTs: Date.now() });
    else navigation.navigate('AddBook', { ts: Date.now() });
  };

  const progressPercent = progress?.total
    ? progress.phase === 'check'
      ? (progress.current / progress.total) * 15
      : 15 + (progress.current / progress.total) * 85
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>ПЕРЕДАЧА КНИГ</Text>
        <Text style={styles.title}>Экспорт и импорт</Text>
        <Text style={styles.subtitle}>
          Импортируйте книги CBZ с проверкой spice.txt, дополняйте их архивами DFCBZ, редактируйте и
          экспортируйте книги из коллекции.
        </Text>

        {progress ? <ImportProgressBar label={phaseText} percent={progressPercent} /> : null}

        {error ? (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={18} color={Theme.colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {report ? (
          <View style={styles.reportCard}>
            <Ionicons name="checkmark-circle-outline" size={18} color={Theme.colors.success} />
            <View style={styles.reportBody}>
              <Text style={styles.reportText}>{report}</Text>
              {importedBook && importedBook.missing.length > 0 ? (
                <TouchableOpacity
                  style={styles.inlineBtn}
                  activeOpacity={0.75}
                  onPress={() => openEditor(importedBook.id)}
                >
                  <Ionicons name="create-outline" size={16} color={Theme.colors.accent} />
                  <Text style={styles.inlineBtnText}>Дополнить в редакторе</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Импорт книги CBZ</Text>
          <Text style={styles.sectionNote}>
            Архив проверяется на целостность, страницы PNG или JPEG обязательны, WAV и MP3
            добавляются автоматически. Из spice.txt берётся полный список страниц.
          </Text>
          {collections.length > 0 ? (
            <ScrollView
              horizontal
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsRow}
              showsHorizontalScrollIndicator={false}
            >
              {collections.map((c) => {
                const active = collectionId === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.chip, active ? styles.chipActive : null]}
                    activeOpacity={0.75}
                    onPress={() => setCollectionId(c.id)}
                  >
                    <Text
                      style={[styles.chipText, active ? styles.chipTextActive : null]}
                      numberOfLines={1}
                    >
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.chip, collectionId === '__new__' ? styles.chipActive : null]}
                activeOpacity={0.75}
                onPress={() => setCollectionId('__new__')}
              >
                <Text
                  style={[styles.chipText, collectionId === '__new__' ? styles.chipTextActive : null]}
                  numberOfLines={1}
                >
                  Импортированные
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}
          <TouchableOpacity
            style={[styles.primaryBtn, busy ? styles.btnDim : null]}
            activeOpacity={0.85}
            onPress={handleImportCbz}
            disabled={!!busy}
          >
            {busy === 'cbz' ? (
              <ActivityIndicator color={Theme.colors.textInverse} />
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={18} color={Theme.colors.textInverse} />
                <Text style={styles.primaryBtnText}>Импортировать файл CBZ</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Дополнение DFCBZ</Text>
          <Text style={styles.sectionNote}>
            Архив DFCBZ вливается в выбранную книгу: закрывает недостающие страницы из spice.txt,
            добавляет озвучку, фон и карту.
          </Text>
          {localBooks.length > 0 ? (
            <ScrollView
              horizontal
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsRow}
              showsHorizontalScrollIndicator={false}
            >
              {localBooks.map((b) => {
                const active = dfcbzBookId === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chip, active ? styles.chipActive : null]}
                    activeOpacity={0.75}
                    onPress={() => setDfcbzBookId(b.id)}
                  >
                    <Text
                      style={[styles.chipText, active ? styles.chipTextActive : null]}
                      numberOfLines={1}
                    >
                      {b.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <Text style={styles.hintText}>Сначала добавьте книгу на устройство.</Text>
          )}
          <TouchableOpacity
            style={[styles.outlineBtn, (!dfcbzBookId || busy) && styles.btnDim]}
            activeOpacity={0.75}
            onPress={handleImportDfcbz}
            disabled={!!busy || !dfcbzBookId}
          >
            {busy === 'dfcbz' ? (
              <ActivityIndicator color={Theme.colors.accent} />
            ) : (
              <>
                <Ionicons name="archive-outline" size={18} color={Theme.colors.accent} />
                <Text style={styles.outlineBtnText}>Импортировать файл DFCBZ</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Редактор книг</Text>
          <Text style={styles.sectionNote}>
            Создавайте книги, добавляйте страницы, озвучку, фон, карту и недостающие страницы из
            spice.txt.
          </Text>
          <TouchableOpacity
            style={styles.outlineBtn}
            activeOpacity={0.75}
            onPress={() => openEditor()}
          >
            <Ionicons name="create-outline" size={18} color={Theme.colors.accent} />
            <Text style={styles.outlineBtnText}>Открыть редактор книг</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.listTitle}>Книги на устройстве</Text>
        {localBooks.length === 0 ? (
          <Text style={styles.hintText}>
            Локальных книг пока нет. Импортируйте CBZ или создайте книгу в редакторе.
          </Text>
        ) : (
          localBooks.map((b) => (
            <View key={b.id} style={styles.bookRow}>
              <View style={styles.bookInfo}>
                <Text style={styles.bookName} numberOfLines={2}>
                  {b.title}
                </Text>
                <Text style={styles.bookMeta}>
                  {b.pageCount} {plural(b.pageCount, ['страница', 'страницы', 'страниц'])}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.smallBtn}
                activeOpacity={0.75}
                onPress={() => openEditor(b.id)}
              >
                <Ionicons name="create-outline" size={16} color={Theme.colors.accent} />
                <Text style={styles.smallBtnText}>Редактор</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallBtn}
                activeOpacity={0.75}
                onPress={() => handleExport(b)}
                disabled={!!busy}
              >
                {busy === `export-${b.id}` ? (
                  <ActivityIndicator size="small" color={Theme.colors.accent} />
                ) : (
                  <>
                    <Ionicons name="download-outline" size={16} color={Theme.colors.accent} />
                    <Text style={styles.smallBtnText}>CBZ</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.colors.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 },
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
    marginBottom: 16,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 14,
    marginTop: 14,
  },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 27,
    color: Theme.colors.text,
    fontWeight: '700',
    marginBottom: 6,
  },
  sectionNote: { fontSize: 13, lineHeight: 19, color: Theme.colors.textSecondary, marginBottom: 10 },
  hintText: { fontSize: 14, lineHeight: 20, color: Theme.colors.textSecondary, marginBottom: 10 },
  chipsScroll: { flexGrow: 0, marginBottom: 10 },
  chipsRow: { alignItems: 'center', gap: 8, paddingVertical: 2 },
  chip: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 200,
  },
  chipActive: { backgroundColor: Theme.colors.primary, borderColor: Theme.colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Theme.colors.text },
  chipTextActive: { color: Theme.colors.textInverse },
  primaryBtn: {
    height: 50,
    borderRadius: 8,
    backgroundColor: Theme.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: Theme.colors.textInverse, fontSize: 15, fontWeight: '700' },
  outlineBtn: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.colors.accent,
    backgroundColor: Theme.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  outlineBtnText: { color: Theme.colors.accent, fontSize: 15, fontWeight: '700' },
  btnDim: { opacity: 0.55 },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.danger,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  errorText: { flex: 1, fontSize: 13, lineHeight: 19, color: Theme.colors.danger },
  reportCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.success,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  reportBody: { flex: 1 },
  reportText: { fontSize: 13, lineHeight: 19, color: Theme.colors.text },
  inlineBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, minHeight: 36 },
  inlineBtnText: { fontSize: 14, fontWeight: '700', color: Theme.colors.accent },
  listTitle: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 27,
    color: Theme.colors.text,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 10,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  bookInfo: { flex: 1 },
  bookName: { fontFamily: SERIF, fontSize: 16, lineHeight: 21, color: Theme.colors.text, fontWeight: '700' },
  bookMeta: { fontSize: 12, color: Theme.colors.textSecondary, marginTop: 2 },
  smallBtn: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.colors.accent,
    backgroundColor: Theme.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  smallBtnText: { fontSize: 13, fontWeight: '700', color: Theme.colors.accent },
});
