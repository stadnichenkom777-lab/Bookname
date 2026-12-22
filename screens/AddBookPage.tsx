import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Theme } from '../theme/AppTheme';
import { useLibrary } from '../contexts/LibraryContext';
import { makeId } from '../utils/id';
import { plural } from '../utils/plural';
import ImportProgressBar from '../components/ImportProgress';
import {
  ImportProgress as ImportProgressState,
  ScanRow,
  ScannedBook,
  baseName,
  bookBzDir,
  createBookFolders,
  getSpiceStatus,
  importBaseFiles,
  importCbzBook,
  importDfcbzArchive,
  importMapFile,
  importMissingPages,
  importReportText,
  importSupplementFiles,
  kindOf,
  mergeSupplement,
  removeBookFolder,
  scanBook,
  scanSupplement,
} from '../utils/bookFiles';
import { ZipError } from '../utils/zip';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;
const EMPTY_IMG =
  'https://snappbundlestorage.blob.core.windows.net/app-assets/1797448413481-rjt5p4/art/add_book_empty.jpg';

type ImportButtonProps = {
  icon: any;
  title: string;
  hint: string;
  onPress: () => void;
  loading: boolean;
  disabled: boolean;
};

function ImportButton({ icon, title, hint, onPress, loading, disabled }: ImportButtonProps) {
  return (
    <TouchableOpacity
      style={[styles.importBtn, disabled && !loading ? styles.btnDim : null]}
      activeOpacity={0.75}
      onPress={onPress}
      disabled={disabled}
    >
      {loading ? (
        <ActivityIndicator color={Theme.colors.accent} />
      ) : (
        <>
          <Ionicons name={icon} size={22} color={Theme.colors.accent} />
          <Text style={styles.importTitle}>{title}</Text>
          <Text style={styles.importHint}>{hint}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

function PageRow({ row }: { row: ScanRow }) {
  return (
    <View style={styles.pageRow}>
      <Text style={styles.pageNum}>{row.num != null ? String(row.num).padStart(3, '0') : '—'}</Text>
      <View style={styles.pageFiles}>
        <View style={styles.fileLine}>
          <Ionicons
            name={row.image ? 'image-outline' : 'alert-circle-outline'}
            size={15}
            color={row.image ? Theme.colors.success : Theme.colors.warning}
          />
          <Text style={[styles.fileName, !row.image ? styles.fileNameWarn : null]}>
            {row.image || 'страница не добавлена'}
          </Text>
        </View>
        {row.wav ? (
          <View style={styles.fileLine}>
            <Ionicons name="mic-outline" size={15} color={Theme.colors.accent} />
            <Text style={styles.fileName}>{row.wav}</Text>
          </View>
        ) : null}
        {row.mp3 ? (
          <View style={styles.fileLine}>
            <Ionicons name="musical-notes-outline" size={15} color={Theme.colors.accent} />
            <Text style={styles.fileName}>{row.mp3}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function AddBookPage({ route, navigation }: any) {
  const { collections, books, loaded, createCollection, addBook, updateBook } = useLibrary();

  const [title, setTitle] = useState('');
  const [collectionId, setCollectionId] = useState<string>('__new__');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [bookId, setBookId] = useState<string | null>(null);
  const [bookTitleSaved, setBookTitleSaved] = useState('');
  const [scan, setScan] = useState<ScannedBook | null>(null);
  const [supplement, setSupplement] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [progress, setProgress] = useState<ImportProgressState | null>(null);
  const [phaseText, setPhaseText] = useState('');
  const [missingPages, setMissingPages] = useState<number[]>([]);
  const [spiceExpected, setSpiceExpected] = useState(0);

  const paramCollectionId = route?.params?.collectionId;
  const paramTs = route?.params?.ts;
  const paramEditBookId = route?.params?.editBookId;
  const paramEditTs = route?.params?.editTs;

  useEffect(() => {
    if (!loaded || bookId) return;
    if (paramCollectionId && collections.some((c) => c.id === paramCollectionId)) {
      setCollectionId(paramCollectionId);
    } else if (collectionId !== '__new__' && !collections.some((c) => c.id === collectionId)) {
      setCollectionId(collections.length ? collections[0].id : '__new__');
    }
    if (!collections.length) setCollectionId('__new__');
  }, [loaded, paramCollectionId, paramTs, collections.length]);

  const refresh = useCallback(
    async (id: string) => {
      const s = await scanBook(id);
      setScan(s);
      setSupplement(await scanSupplement(id));
      const st = await getSpiceStatus(id);
      setMissingPages(st.missing);
      setSpiceExpected(st.expected.length);
      updateBook(id, {
        pageCount: s.pageCount,
        coverUri: s.cover
          ? bookBzDir(id) + s.cover
          : s.pages.length
            ? bookBzDir(id) + s.pages[0]
            : undefined,
      });
      return s;
    },
    [updateBook]
  );

  useEffect(() => {
    if (!loaded || !paramEditBookId) return;
    if (bookId === paramEditBookId) return;
    const b = books.find((x) => x.id === paramEditBookId);
    if (!b) return;
    setBookId(b.id);
    setBookTitleSaved(b.title);
    setTitle(b.title);
    setMessage('');
    setFormError('');
    refresh(b.id);
  }, [loaded, paramEditBookId, paramEditTs]);

  const pickAssets = async (multiple: boolean) => {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      multiple,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return null;
    return res.assets || [];
  };

  const handleCreate = async () => {
    if (busy) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Введите название книги');
      return;
    }
    let targetCollectionId = collectionId;
    if (collectionId === '__new__') {
      const name = newCollectionName.trim();
      if (!name) {
        setFormError('Введите название новой коллекции');
        return;
      }
      if (collections.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
        setFormError('Коллекция с таким названием уже есть. Выберите её в списке выше.');
        return;
      }
    }
    setFormError('');
    setBusy('create');
    try {
      if (collectionId === '__new__') {
        const col = createCollection(newCollectionName.trim());
        if (!col) throw new Error('collection');
        targetCollectionId = col.id;
        setCollectionId(col.id);
        setNewCollectionName('');
      }
      const id = makeId();
      await createBookFolders(id);
      addBook({ id, title: cleanTitle, collectionId: targetCollectionId, pageCount: 0 });
      setBookId(id);
      setBookTitleSaved(cleanTitle);
      setScan(await scanBook(id));
      setSupplement([]);
      setMessage('');
    } catch {
      setFormError('Не удалось создать папку книги. Проверьте доступ к хранилищу устройства.');
    } finally {
      setBusy(null);
    }
  };

  const handleImportCbz = async () => {
    if (busy) return;
    setFormError('');
    setMessage('');
    let assets;
    try {
      assets = await pickAssets(false);
    } catch {
      setFormError('Не удалось открыть выбор файла');
      return;
    }
    if (!assets || !assets.length) return;
    const file = assets[0];
    const fileName = file.name || 'book.cbz';
    const cleanTitle = title.trim() || baseName(fileName).trim() || 'Импортированная книга';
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
          setFormError('В архиве не найдено страниц PNG или JPEG');
          return;
        }
        throw err;
      }
      const { result: res, scan: scanned, spice } = imported;
      let targetCollectionId = collectionId;
      if (collectionId === '__new__') {
        const wantedName = newCollectionName.trim() || 'Импортированные';
        const existing = collections.find(
          (c) => c.name.trim().toLowerCase() === wantedName.toLowerCase()
        );
        if (existing) {
          targetCollectionId = existing.id;
        } else {
          const col = createCollection(wantedName);
          if (!col) throw new Error('collection');
          targetCollectionId = col.id;
        }
        setCollectionId(targetCollectionId);
        setNewCollectionName('');
      }
      addBook({ id, title: cleanTitle, collectionId: targetCollectionId, pageCount: scanned.pageCount });
      added = true;
      setBookId(id);
      setBookTitleSaved(cleanTitle);
      setTitle('');
      updateBook(id, {
        pageCount: scanned.pageCount,
        coverUri: scanned.cover
          ? bookBzDir(id) + scanned.cover
          : scanned.pages.length
            ? bookBzDir(id) + scanned.pages[0]
            : undefined,
      });
      await refresh(id);
      setMessage(`Архив CBZ импортирован. ${importReportText(res, spice)}`);
    } catch (err) {
      if (!added) await removeBookFolder(id);
      setFormError(
        err instanceof ZipError ? err.message : 'Не удалось импортировать архив CBZ. Попробуйте ещё раз.'
      );
    } finally {
      setBusy(null);
      setProgress(null);
      setPhaseText('');
    }
  };

  const handleImportMissing = async () => {
    if (!bookId || busy) return;
    setMessage('');
    try {
      const assets = await pickAssets(true);
      if (!assets || !assets.length) return;
      const matching = assets.filter((a) => kindOf(a.name || a.uri) === 'image');
      if (!matching.length) {
        setMessage('Среди выбранных файлов нет изображений PNG или JPEG');
        return;
      }
      setBusy('missing');
      const r = await importMissingPages(bookId, matching);
      await refresh(bookId);
      let text = r.added ? `Недостающие страницы добавлены: ${r.added}` : 'Страницы не добавлены';
      if (r.remaining.length) text += `. Всё ещё не хватает: ${r.remaining.join(', ')}`;
      else text += '. Все страницы из spice.txt на месте';
      setMessage(text);
    } catch {
      setMessage('Не удалось добавить недостающие страницы. Попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async (kind: 'pages' | 'voice' | 'bg' | 'map') => {
    if (!bookId || busy) return;
    setMessage('');
    try {
      if (kind === 'map') {
        const assets = await pickAssets(false);
        if (!assets || !assets.length) return;
        const txt = assets.find((a) => kindOf(a.name || a.uri) === 'txt');
        if (!txt) {
          setMessage('Выберите файл карты в формате .txt');
          return;
        }
        setBusy('map');
        const r = await importMapFile(bookId, txt);
        if (!r.added) {
          setMessage('В файле карты нет подходящих строк вида 001.png_001.wav_001.mp3');
        } else {
          setMessage(`Карта добавлена: строк ${r.added}`);
        }
      } else {
        const assets = await pickAssets(true);
        if (!assets || !assets.length) return;
        const want = kind === 'pages' ? 'image' : kind === 'voice' ? 'wav' : 'mp3';
        const matching = assets.filter((a) => kindOf(a.name || a.uri) === want);
        if (!matching.length) {
          setMessage(
            kind === 'pages'
              ? 'Среди выбранных файлов нет изображений PNG или JPG'
              : kind === 'voice'
                ? 'Среди выбранных файлов нет озвучки WAV'
                : 'Среди выбранных файлов нет музыки MP3'
          );
          return;
        }
        setBusy(kind);
        const r = await importBaseFiles(bookId, kind, matching);
        const noun = kind === 'pages' ? 'Страниц' : kind === 'voice' ? 'Озвучек' : 'Фонов';
        setMessage(`${noun} добавлено: ${r.added}${r.skipped ? `, пропущено: ${r.skipped}` : ''}`);
      }
      await refresh(bookId);
    } catch {
      setMessage('Не удалось импортировать файлы. Попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  };

  const handleImportSupplement = async () => {
    if (!bookId || busy) return;
    setMessage('');
    try {
      const assets = await pickAssets(true);
      if (!assets || !assets.length) return;
      setBusy('sup-import');
      const r = await importSupplementFiles(bookId, assets);
      if (r.added) {
        setMessage(
          `В папку FileBz добавлено файлов: ${r.added}${r.skipped ? `, пропущено: ${r.skipped}` : ''}`
        );
      } else {
        setMessage('Подходящие файлы не выбраны. Нужны PNG, JPG, WAV, MP3 или TXT.');
      }
      await refresh(bookId);
    } catch {
      setMessage('Не удалось добавить файлы дополнения');
    } finally {
      setBusy(null);
    }
  };

  const handleMerge = async () => {
    if (!bookId || busy) return;
    setMessage('');
    setBusy('sup-merge');
    try {
      const r = await mergeSupplement(bookId);
      const parts: string[] = [];
      if (r.pages) parts.push(`новых страниц: ${r.pages}`);
      if (r.audio) parts.push(`аудиофайлов: ${r.audio}`);
      if (r.maps) parts.push(`карт: ${r.maps}`);
      let text = parts.length
        ? `Дополнение влито в книгу (${parts.join(', ')})`
        : 'Подходящих страниц или аудио для добавления не найдено';
      if (r.skipped.length) text += `. Пропущено: ${r.skipped.join(', ')}`;
      setMessage(text);
      await refresh(bookId);
    } catch {
      setMessage('Не удалось влить дополнение. Проверьте файлы и попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  };

  const handleImportDfcbz = async () => {
    if (!bookId || busy) return;
    setMessage('');
    try {
      const assets = await pickAssets(false);
      if (!assets || !assets.length) return;
      setBusy('dfcbz');
      setProgress({ phase: 'check', current: 0, total: 1 });
      setPhaseText('Проверка целостности DFCBZ…');
      const r = await importDfcbzArchive(bookId, assets[0].uri, (p) => {
        setProgress(p);
        setPhaseText(
          p.phase === 'check' ? 'Проверка целостности DFCBZ…' : 'Загрузка дополнения в офлайн…'
        );
      });
      await refresh(bookId);
      if (!r.pages && !r.voice && !r.bg && !r.maps) {
        setMessage('В архиве DFCBZ не найдено подходящих файлов (PNG, JPG, WAV, MP3, TXT)');
      } else {
        const parts: string[] = [];
        if (r.mergedPages) parts.push(`новых страниц: ${r.mergedPages}`);
        if (r.mergedAudio) parts.push(`аудиофайлов: ${r.mergedAudio}`);
        if (r.mergedMaps) parts.push(`карт: ${r.mergedMaps}`);
        const head = parts.length
          ? `Архив DFCBZ импортирован и влит в книгу (${parts.join(', ')})`
          : 'Архив DFCBZ распакован, но новых страниц или аудио для книги не найдено';
        setMessage(`${head}${r.skipped ? `. Пропущено файлов: ${r.skipped}` : ''}`);
      }
    } catch (err) {
      setMessage(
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

  const resetDraft = () => {
    setBookId(null);
    setBookTitleSaved('');
    setScan(null);
    setSupplement([]);
    setTitle('');
    setMessage('');
    setFormError('');
    setBusy(null);
    setProgress(null);
    setPhaseText('');
    setMissingPages([]);
    setSpiceExpected(0);
  };

  const handleFinish = (goToCollection: boolean) => {
    if (!bookId || !scan) return;
    if (scan.pageCount === 0) {
      setFormError('Добавьте хотя бы одну страницу PNG или JPG, чтобы сохранить книгу');
      return;
    }
    setFormError('');
    resetDraft();
    if (goToCollection) navigation.navigate('Collection');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>МАСТЕРСКАЯ CBZ</Text>
        <Text style={styles.title}>Добавить книгу</Text>
        <Text style={styles.subtitle}>
          Соберите книгу CBZ из страниц и звука, а дополнения DFCBZ вливайте в неё по частям.
        </Text>

        {progress ? (
          <ImportProgressBar
            label={phaseText}
            percent={
              progress.total
                ? progress.phase === 'check'
                  ? (progress.current / progress.total) * 15
                  : 15 + (progress.current / progress.total) * 85
                : 0
            }
          />
        ) : null}

        {!bookId ? (
          <>
            <Image source={{ uri: EMPTY_IMG }} contentFit="cover" style={styles.emptyImg} transition={150} />
            <Text style={styles.caption}>
              Шаг 1 из 3. Создайте папку CBZ: внутри появятся BookBz для самой книги и FileBz для дополнения DFCBZ.
            </Text>

            <View style={styles.card}>
              <Text style={styles.label}>Название книги</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  if (formError) setFormError('');
                }}
                placeholder="Например, «Тайна старой башни»"
                placeholderTextColor={Theme.colors.placeholder}
                returnKeyType="done"
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>Коллекция</Text>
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
                        onPress={() => {
                          setCollectionId(c.id);
                          if (formError) setFormError('');
                        }}
                      >
                        <Text style={[styles.chipText, active ? styles.chipTextActive : null]} numberOfLines={1}>
                          {c.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.chip, collectionId === '__new__' ? styles.chipActive : null]}
                    activeOpacity={0.75}
                    onPress={() => {
                      setCollectionId('__new__');
                      if (formError) setFormError('');
                    }}
                  >
                    <Ionicons
                      name="add"
                      size={15}
                      color={collectionId === '__new__' ? Theme.colors.textInverse : Theme.colors.accent}
                    />
                    <Text
                      style={[styles.chipText, collectionId === '__new__' ? styles.chipTextActive : null]}
                      numberOfLines={1}
                    >
                      Новая
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              ) : (
                <Text style={styles.hintText}>Коллекций пока нет — первая будет создана вместе с книгой.</Text>
              )}

              {collectionId === '__new__' ? (
                <>
                  <Text style={[styles.label, styles.labelSecond]}>Название новой коллекции</Text>
                  <TextInput
                    style={styles.input}
                    value={newCollectionName}
                    onChangeText={(t) => {
                      setNewCollectionName(t);
                      if (formError) setFormError('');
                    }}
                    placeholder="Например, «Космос и приключения»"
                    placeholderTextColor={Theme.colors.placeholder}
                    returnKeyType="done"
                  />
                </>
              ) : null}
            </View>

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <TouchableOpacity
              style={[styles.primaryBtn, busy === 'create' ? styles.btnDim : null]}
              activeOpacity={0.85}
              onPress={handleCreate}
              disabled={busy === 'create'}
            >
              {busy === 'create' ? (
                <ActivityIndicator color={Theme.colors.textInverse} />
              ) : (
                <>
                  <Ionicons name="folder-open-outline" size={19} color={Theme.colors.textInverse} />
                  <Text style={styles.primaryBtnText}>Создать папку CBZ</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.stepsLine}>Далее: 2. Импорт файлов → 3. Готово</Text>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>или готовый архив</Text>
              <View style={styles.orLine} />
            </View>

            <TouchableOpacity
              style={[styles.outlineBtn, busy && busy !== 'cbz' ? styles.btnDim : null]}
              activeOpacity={0.75}
              onPress={handleImportCbz}
              disabled={!!busy}
            >
              {busy === 'cbz' ? (
                <ActivityIndicator color={Theme.colors.accent} />
              ) : (
                <>
                  <Ionicons name="cloud-upload-outline" size={18} color={Theme.colors.accent} />
                  <Text style={styles.outlineBtnText}>Импортировать файл CBZ</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.importNote}>
              Архив .cbz распакуется в книгу: страницы PNG или JPG, озвучка WAV, фон MP3 и карта TXT. Если
              название не указано, оно возьмётся из имени файла.
            </Text>
          </>
        ) : (
          <>
            <View style={styles.draftCard}>
              <Text style={styles.draftKicker}>ПАПКА CBZ СОЗДАНА</Text>
              <Text style={styles.draftTitle}>{bookTitleSaved}</Text>
              <View style={styles.folderRow}>
                <Ionicons name="folder-open-outline" size={18} color={Theme.colors.accent} />
                <Text style={styles.folderName}>BookBz</Text>
                <Text style={styles.folderDesc}>книга: страницы, озвучка, фон, карта</Text>
              </View>
              <View style={styles.folderRow}>
                <Ionicons name="folder-outline" size={18} color={Theme.colors.textSecondary} />
                <Text style={styles.folderName}>FileBz</Text>
                <Text style={styles.folderDesc}>дополнение DFCBZ</Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Шаг 2. Файлы книги</Text>
            <View style={styles.importGrid}>
              <ImportButton
                icon="image-outline"
                title="Страницы"
                hint="PNG, JPG"
                onPress={() => handleImport('pages')}
                loading={busy === 'pages'}
                disabled={!!busy}
              />
              <ImportButton
                icon="mic-outline"
                title="Озвучка"
                hint="WAV"
                onPress={() => handleImport('voice')}
                loading={busy === 'voice'}
                disabled={!!busy}
              />
              <ImportButton
                icon="musical-notes-outline"
                title="Фон"
                hint="MP3"
                onPress={() => handleImport('bg')}
                loading={busy === 'bg'}
                disabled={!!busy}
              />
              <ImportButton
                icon="document-text-outline"
                title="Карта"
                hint="TXT"
                onPress={() => handleImport('map')}
                loading={busy === 'map'}
                disabled={!!busy}
              />
            </View>
            <Text style={styles.mapHint}>
              Карта связывает страницу со звуком. Пример строки: 001.png_001.wav_001.mp3
            </Text>

            {scan && scan.rows.length > 0 ? (
              <View style={styles.rowsCard}>
                {scan.rows.map((row, idx) => (
                  <PageRow key={`${row.num ?? 'x'}-${row.image || row.wav || row.mp3 || idx}`} row={row} />
                ))}
              </View>
            ) : (
              <Text style={styles.hintText}>
                Файлы ещё не импортированы. Начните со страниц PNG или JPG, затем добавьте озвучку WAV и фон MP3.
              </Text>
            )}

            {scan && scan.rules.length > 0 ? (
              <Text style={styles.mapHint}>
                В карте {scan.rules.length} {plural(scan.rules.length, ['строка', 'строки', 'строк'])}.
              </Text>
            ) : null}

            {scan && scan.issues.length > 0 ? (
              <View style={styles.issuesCard}>
                <Text style={styles.issuesTitle}>Проверка карты</Text>
                {scan.issues.map((s, i) => (
                  <Text key={i} style={styles.issueLine}>
                    • {s}
                  </Text>
                ))}
              </View>
            ) : null}

            {missingPages.length > 0 ? (
              <View style={styles.missingCard}>
                <Text style={styles.missingTitle}>Не хватает страниц по spice.txt</Text>
                <Text style={styles.missingText}>
                  В spice.txt указано страниц: {spiceExpected}. Не хватает: {missingPages.join(', ')}.
                  Добавьте недостающие страницы вручную или импортируйте дополнение DFCBZ.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, styles.missingBtn, busy ? styles.btnDim : null]}
                  activeOpacity={0.85}
                  onPress={handleImportMissing}
                  disabled={!!busy}
                >
                  {busy === 'missing' ? (
                    <ActivityIndicator color={Theme.colors.textInverse} />
                  ) : (
                    <>
                      <Ionicons name="image-outline" size={18} color={Theme.colors.textInverse} />
                      <Text style={styles.primaryBtnText}>Добавить недостающие страницы</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : spiceExpected > 0 ? (
              <Text style={styles.mapHint}>
                По spice.txt все страницы ({spiceExpected}) на месте.
              </Text>
            ) : null}

            <Text style={styles.sectionTitle}>Шаг 3. Дополнение DFCBZ</Text>
            <Text style={styles.sectionNote}>
              Файлы из FileBz вливаются в книгу BookBz: новые страницы получают следующие номера, а озвучка и фон
              привязываются к ним.
            </Text>
            <TouchableOpacity
              style={[styles.outlineBtn, busy && busy !== 'sup-import' ? styles.btnDim : null]}
              activeOpacity={0.75}
              onPress={handleImportSupplement}
              disabled={!!busy}
            >
              {busy === 'sup-import' ? (
                <ActivityIndicator color={Theme.colors.accent} />
              ) : (
                <>
                  <Ionicons name="folder-open-outline" size={18} color={Theme.colors.accent} />
                  <Text style={styles.outlineBtnText}>Выбрать файлы для FileBz</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.outlineBtn, styles.dfcbzBtn, busy && busy !== 'dfcbz' ? styles.btnDim : null]}
              activeOpacity={0.75}
              onPress={handleImportDfcbz}
              disabled={!!busy}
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

            {supplement.length > 0 ? (
              <View style={styles.supCard}>
                <Text style={styles.supTitle}>
                  В папке FileBz: {supplement.length} {plural(supplement.length, ['файл', 'файла', 'файлов'])}
                </Text>
                <View style={styles.supFiles}>
                  {supplement.map((f) => (
                    <View key={f} style={styles.supChip}>
                      <Text style={styles.supChipText}>{f}</Text>
                    </View>
                  ))}
                </View>
                <TouchableOpacity
                  style={[styles.primaryBtn, styles.supMergeBtn, busy && busy !== 'sup-merge' ? styles.btnDim : null]}
                  activeOpacity={0.85}
                  onPress={handleMerge}
                  disabled={!!busy}
                >
                  {busy === 'sup-merge' ? (
                    <ActivityIndicator color={Theme.colors.textInverse} />
                  ) : (
                    <>
                      <Ionicons name="git-merge-outline" size={18} color={Theme.colors.textInverse} />
                      <Text style={styles.primaryBtnText}>Влить в книгу CBZ</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.hintText}>Папка FileBz пуста.</Text>
            )}

            {message ? (
              <View style={styles.messageCard}>
                <Ionicons name="information-circle-outline" size={18} color={Theme.colors.accent} />
                <Text style={styles.messageText}>{message}</Text>
              </View>
            ) : null}

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <TouchableOpacity style={styles.primaryBtn} activeOpacity={0.85} onPress={() => handleFinish(true)}>
              <Ionicons name="checkmark-circle-outline" size={19} color={Theme.colors.textInverse} />
              <Text style={styles.primaryBtnText}>Готово — в коллекцию</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.outlineBtn, styles.secondFinishBtn]}
              activeOpacity={0.75}
              onPress={() => handleFinish(false)}
            >
              <Text style={styles.outlineBtnText}>Сохранить и добавить ещё книгу</Text>
            </TouchableOpacity>
          </>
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
    marginBottom: 18,
  },

  emptyImg: {
    width: '72%',
    aspectRatio: 1,
    alignSelf: 'center',
    borderRadius: 8,
    backgroundColor: Theme.colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.divider,
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 18,
  },

  card: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 14,
    marginBottom: 14,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  labelSecond: { marginTop: 14 },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: Theme.colors.text,
    backgroundColor: Theme.colors.background,
  },
  chipsScroll: { flexGrow: 0, marginHorizontal: -2 },
  chipsRow: { alignItems: 'center', gap: 8, paddingHorizontal: 2, paddingVertical: 2 },
  chip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    maxWidth: 220,
  },
  chipActive: { backgroundColor: Theme.colors.primary, borderColor: Theme.colors.primary },
  chipText: { fontSize: 14, fontWeight: '600', color: Theme.colors.text },
  chipTextActive: { color: Theme.colors.textInverse },
  hintText: { fontSize: 14, lineHeight: 20, color: Theme.colors.textSecondary },

  errorText: { color: Theme.colors.danger, fontSize: 13, lineHeight: 18, marginBottom: 10 },

  primaryBtn: {
    height: 50,
    borderRadius: 8,
    backgroundColor: Theme.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 4,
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
    paddingHorizontal: 16,
    marginTop: 4,
  },
  outlineBtnText: { color: Theme.colors.accent, fontSize: 15, fontWeight: '700' },
  btnDim: { opacity: 0.55 },
  stepsLine: {
    textAlign: 'center',
    fontSize: 12,
    color: Theme.colors.textMuted,
    marginTop: 12,
  },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 12 },
  orLine: { flex: 1, height: 1, backgroundColor: Theme.colors.divider },
  orText: { fontSize: 12, color: Theme.colors.textMuted },
  importNote: {
    fontSize: 12,
    lineHeight: 18,
    color: Theme.colors.textMuted,
    marginTop: 10,
  },

  draftCard: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 14,
    marginBottom: 20,
  },
  draftKicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: Theme.colors.success,
    marginBottom: 4,
  },
  draftTitle: {
    fontFamily: SERIF,
    fontSize: 24,
    lineHeight: 30,
    color: Theme.colors.text,
    fontWeight: '700',
    marginBottom: 10,
  },
  folderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  folderName: { fontSize: 14, fontWeight: '700', color: Theme.colors.text },
  folderDesc: { fontSize: 13, color: Theme.colors.textSecondary, flex: 1 },

  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 27,
    color: Theme.colors.text,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 10,
  },
  sectionNote: {
    fontSize: 13,
    lineHeight: 19,
    color: Theme.colors.textSecondary,
    marginBottom: 12,
  },

  importGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  importBtn: {
    width: '48%',
    minHeight: 92,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 12,
    gap: 4,
  },
  importTitle: { fontSize: 15, fontWeight: '700', color: Theme.colors.text },
  importHint: { fontSize: 12, color: Theme.colors.textSecondary },
  mapHint: {
    fontSize: 12,
    lineHeight: 18,
    color: Theme.colors.textMuted,
    marginBottom: 12,
  },

  rowsCard: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.divider,
  },
  pageNum: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: '700',
    color: Theme.colors.accent,
    width: 54,
  },
  pageFiles: { flex: 1, gap: 3 },
  fileLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fileName: { fontSize: 14, color: Theme.colors.text },
  fileNameWarn: { color: Theme.colors.warning },

  issuesCard: {
    backgroundColor: Theme.colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.warning,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  issuesTitle: { fontSize: 13, fontWeight: '700', color: Theme.colors.text, marginBottom: 6 },
  issueLine: { fontSize: 13, lineHeight: 19, color: Theme.colors.textSecondary },

  supCard: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  supTitle: { fontSize: 14, fontWeight: '700', color: Theme.colors.text, marginBottom: 8 },
  supFiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  supChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: Theme.colors.backgroundSecondary,
  },
  supChipText: { fontSize: 12, color: Theme.colors.textSecondary },
  supMergeBtn: { marginTop: 8 },

  messageCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.accent,
    borderRadius: 8,
    padding: 12,
    marginTop: 14,
    marginBottom: 12,
  },
  messageText: { flex: 1, fontSize: 13, lineHeight: 19, color: Theme.colors.text },

  secondFinishBtn: { marginTop: 10 },
  dfcbzBtn: { marginTop: 10 },
  missingCard: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.warning,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  missingTitle: { fontSize: 14, fontWeight: '700', color: Theme.colors.text, marginBottom: 6 },
  missingText: { fontSize: 13, lineHeight: 19, color: Theme.colors.textSecondary },
  missingBtn: { marginTop: 10 },
});
