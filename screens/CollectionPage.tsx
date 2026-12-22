import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Theme } from '../theme/AppTheme';
import { Book, Collection, useLibrary } from '../contexts/LibraryContext';
import { plural } from '../utils/plural';
import { toDisplayUri } from '../utils/bookFiles';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;

type BookCardProps = {
  book: Book;
  onOpen: (bookId: string) => void;
};

function BookCard({ book, onOpen }: BookCardProps) {
  const count = Math.max(book.pageCount || 0, 0);
  const [cover, setCover] = useState<string | undefined>(book.coverUri);
  useEffect(() => {
    let active = true;
    setCover(book.coverUri);
    if (book.coverUri) {
      toDisplayUri(book.coverUri).then((u) => {
        if (active) setCover(u);
      });
    }
    return () => {
      active = false;
    };
  }, [book.coverUri]);
  return (
    <TouchableOpacity style={styles.bookCard} activeOpacity={0.8} onPress={() => onOpen(book.id)}>
      {cover ? (
        <Image source={{ uri: cover }} contentFit="cover" style={styles.bookCover} transition={150} />
      ) : (
        <View style={[styles.bookCover, styles.bookCoverEmpty]}>
          <Ionicons name="book-outline" size={28} color={Theme.colors.textMuted} />
        </View>
      )}
      <Text style={styles.bookTitle} numberOfLines={2}>
        {book.title}
      </Text>
      <Text style={styles.bookMeta} numberOfLines={1}>
        {count} {plural(count, ['страница', 'страницы', 'страниц'])}
        {book.kind === 'sample' ? ' · демо' : ''}
      </Text>
    </TouchableOpacity>
  );
}

type CollectionSectionProps = {
  collection: Collection;
  index: number;
  books: Book[];
  expanded: boolean;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenBook: (bookId: string) => void;
  onAddBook: (collectionId: string) => void;
};

function CollectionSection({
  collection,
  index,
  books,
  expanded,
  onToggle,
  onDelete,
  onOpenBook,
  onAddBook,
}: CollectionSectionProps) {
  const count = books.length;
  return (
    <View style={styles.collection}>
      <View style={styles.colHead}>
        <TouchableOpacity style={styles.colToggle} activeOpacity={0.7} onPress={() => onToggle(collection.id)}>
          <Text style={styles.colIndex}>{String(index + 1).padStart(2, '0')}</Text>
          <View style={styles.colTextWrap}>
            <Text style={styles.colName} numberOfLines={2}>
              {collection.name}
            </Text>
            <Text style={styles.colMeta}>
              {count} {plural(count, ['книга', 'книги', 'книг'])}
            </Text>
          </View>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={Theme.colors.textSecondary}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          activeOpacity={0.6}
          onPress={() => onDelete(collection.id)}
          accessibilityRole="button"
          accessibilityLabel={`Удалить коллекцию ${collection.name}`}
        >
          <Ionicons name="trash-outline" size={18} color={Theme.colors.textMuted} />
        </TouchableOpacity>
      </View>

      {expanded ? (
        <View style={styles.colBody}>
          {books.length === 0 ? (
            <Text style={styles.colEmpty}>В коллекции пока нет книг.</Text>
          ) : (
            <View style={styles.bookGrid}>
              {books.map((book) => (
                <BookCard key={book.id} book={book} onOpen={onOpenBook} />
              ))}
            </View>
          )}
          <TouchableOpacity
            style={styles.addBookLink}
            activeOpacity={0.7}
            onPress={() => onAddBook(collection.id)}
          >
            <Ionicons name="add-circle-outline" size={20} color={Theme.colors.accent} />
            <Text style={styles.addBookLinkText}>Добавить книгу в коллекцию</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

export default function CollectionPage({ navigation }: any) {
  const { collections, books, loaded, createCollection, deleteCollection } = useLibrary();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [formError, setFormError] = useState('');
  const initialized = useRef(false);

  useEffect(() => {
    if (loaded && !initialized.current && collections.length > 0) {
      initialized.current = true;
      setExpanded({ [collections[0].id]: true });
    }
  }, [loaded, collections]);

  const visibleBooks = (collectionId: string) =>
    books.filter((b) => b.collectionId === collectionId && (b.kind === 'sample' || b.pageCount > 0));

  const q = query.trim().toLowerCase();
  const shownCollections = collections
    .map((c) => {
      const all = visibleBooks(c.id);
      if (!q) return { collection: c, books: all, matched: true };
      const nameMatch = c.name.toLowerCase().includes(q);
      const bookMatches = all.filter((b) => b.title.toLowerCase().includes(q));
      if (nameMatch) return { collection: c, books: all, matched: true };
      if (bookMatches.length) return { collection: c, books: bookMatches, matched: true };
      return { collection: c, books: [], matched: false };
    })
    .filter((x) => x.matched);

  const toggleCollection = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) {
      setFormError('Введите название коллекции');
      return;
    }
    if (collections.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      setFormError('Коллекция с таким названием уже есть');
      return;
    }
    const col = createCollection(name);
    if (!col) {
      setFormError('Не удалось создать коллекцию');
      return;
    }
    setFormError('');
    setNewName('');
    setCreating(false);
    setExpanded((prev) => ({ ...prev, [col.id]: true }));
  };

  const handleDelete = (id: string) => {
    const col = collections.find((c) => c.id === id);
    if (!col) return;
    Alert.alert(
      'Удалить коллекцию?',
      `Коллекция «${col.name}» и все её книги будут удалены с устройства.`,
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить', style: 'destructive', onPress: () => deleteCollection(id) },
      ]
    );
  };

  const openBook = (bookId: string) => {
    navigation.navigate('Reader', { bookId, startPage: 1 });
  };

  const addBookTo = (collectionId: string) => {
    navigation.navigate('AddBook', { collectionId, ts: Date.now() });
  };

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={Theme.colors.accent} />
          <Text style={styles.loadingText}>Загрузка полки…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>ЛИЧНАЯ ПОЛКА</Text>
        <Text style={styles.title}>Коллекция книг</Text>
        <Text style={styles.subtitle}>
          Ваши комиксы CBZ: страницы, озвучка и фоновый звук в одной папке.
        </Text>

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={Theme.colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск по коллекциям и книгам"
            placeholderTextColor={Theme.colors.placeholder}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity
              onPress={() => setQuery('')}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityLabel="Очистить поиск"
            >
              <Ionicons name="close-circle" size={18} color={Theme.colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {!creating ? (
          <TouchableOpacity
            style={styles.newColBtn}
            activeOpacity={0.85}
            onPress={() => {
              setCreating(true);
              setFormError('');
            }}
          >
            <Ionicons name="add" size={20} color={Theme.colors.textInverse} />
            <Text style={styles.newColBtnText}>Новая коллекция</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.formCard}>
            <Text style={styles.formLabel}>Название коллекции</Text>
            <TextInput
              style={styles.input}
              value={newName}
              onChangeText={(t) => {
                setNewName(t);
                if (formError) setFormError('');
              }}
              placeholder="Например, «Космос и приключения»"
              placeholderTextColor={Theme.colors.placeholder}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreate}
            />
            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                activeOpacity={0.75}
                onPress={() => {
                  setCreating(false);
                  setNewName('');
                  setFormError('');
                }}
              >
                <Text style={styles.secondaryBtnText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryBtn} activeOpacity={0.85} onPress={handleCreate}>
                <Text style={styles.primaryBtnText}>Создать</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {collections.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="library-outline" size={54} color={Theme.colors.accent} />
            <Text style={styles.emptyTitle}>Полка пока пуста</Text>
            <Text style={styles.emptyText}>
              Создайте первую коллекцию, чтобы собирать в ней книги CBZ, дополнения DFCBZ и историю чтения.
            </Text>
            {!creating ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                activeOpacity={0.85}
                onPress={() => setCreating(true)}
              >
                <Text style={styles.primaryBtnText}>Создать коллекцию</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : shownCollections.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="search-outline" size={44} color={Theme.colors.textMuted} />
            <Text style={styles.emptyTitle}>Ничего не найдено</Text>
            <Text style={styles.emptyText}>Попробуйте изменить запрос или очистите поиск.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {shownCollections.map((item, i) => (
              <CollectionSection
                key={item.collection.id}
                collection={item.collection}
                index={collections.findIndex((c) => c.id === item.collection.id) >= 0 ? collections.findIndex((c) => c.id === item.collection.id) : i}
                books={item.books}
                expanded={q.length > 0 ? true : !!expanded[item.collection.id]}
                onToggle={toggleCollection}
                onDelete={handleDelete}
                onOpenBook={openBook}
                onAddBook={addBookTo}
              />
            ))}
          </View>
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

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Theme.colors.text,
    paddingVertical: 0,
  },

  newColBtn: {
    marginTop: 14,
    height: 50,
    borderRadius: 8,
    backgroundColor: Theme.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  newColBtnText: { color: Theme.colors.textInverse, fontSize: 15, fontWeight: '700' },

  formCard: {
    marginTop: 14,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 14,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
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
  errorText: {
    color: Theme.colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
  },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    backgroundColor: Theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryBtnText: { color: Theme.colors.textInverse, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: Theme.colors.text, fontSize: 15, fontWeight: '600' },

  list: { marginTop: 18 },
  collection: {
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
    paddingTop: 14,
    marginBottom: 6,
  },
  colHead: { flexDirection: 'row', alignItems: 'center' },
  colToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingRight: 6 },
  colIndex: {
    fontFamily: SERIF,
    fontSize: 26,
    color: Theme.colors.secondary,
    width: 46,
    fontWeight: '700',
  },
  colTextWrap: { flex: 1, paddingRight: 10 },
  colName: {
    fontFamily: SERIF,
    fontSize: 22,
    lineHeight: 28,
    color: Theme.colors.text,
    fontWeight: '700',
  },
  colMeta: { fontSize: 13, color: Theme.colors.textSecondary, marginTop: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colBody: { paddingLeft: 46, paddingTop: 6, paddingBottom: 14 },
  colEmpty: {
    fontSize: 14,
    color: Theme.colors.textSecondary,
    paddingVertical: 8,
  },
  bookGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  bookCard: { width: '47.5%', marginBottom: 18 },
  bookCover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 8,
    backgroundColor: Theme.colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.divider,
  },
  bookCoverEmpty: { alignItems: 'center', justifyContent: 'center' },
  bookTitle: {
    fontFamily: SERIF,
    fontSize: 16,
    lineHeight: 21,
    color: Theme.colors.text,
    fontWeight: '700',
    marginTop: 8,
  },
  bookMeta: { fontSize: 12, color: Theme.colors.textSecondary, marginTop: 3 },
  addBookLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    marginTop: 2,
  },
  addBookLinkText: { color: Theme.colors.accent, fontSize: 15, fontWeight: '700' },

  emptyWrap: {
    alignItems: 'center',
    paddingTop: 44,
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
});
