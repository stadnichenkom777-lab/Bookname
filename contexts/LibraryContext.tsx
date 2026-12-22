import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { bookBzDir, removeBookFolder, scanBook } from '../utils/bookFiles';
import { makeId } from '../utils/id';

export type Collection = {
  id: string;
  name: string;
  createdAt: number;
};

export type Book = {
  id: string;
  title: string;
  collectionId: string;
  kind: 'sample' | 'local';
  coverUri?: string;
  pageCount: number;
  createdAt: number;
};

export type HistoryEntry = {
  bookId: string;
  title: string;
  coverUri?: string;
  page: number;
  totalPages: number;
  readAt: number;
};

type LibraryState = {
  collections: Collection[];
  books: Book[];
  history: HistoryEntry[];
};

type LibraryContextValue = LibraryState & {
  loaded: boolean;
  createCollection: (name: string) => Collection | null;
  deleteCollection: (id: string) => void;
  addBook: (input: { id: string; title: string; collectionId: string; pageCount: number }) => void;
  updateBook: (id: string, patch: Partial<Book>) => void;
  removeBook: (id: string) => void;
  recordHistory: (entry: Omit<HistoryEntry, 'readAt'>) => void;
  removeHistory: (bookId: string) => void;
};

const STORAGE_KEY = 'cbz_reader_library_v1';

const COVER_1 = 'https://snappbundlestorage.blob.core.windows.net/app-assets/1797448413481-rjt5p4/art/book_cover_1.jpg';
const COVER_2 = 'https://snappbundlestorage.blob.core.windows.net/app-assets/1797448413481-rjt5p4/art/book_cover_2.jpg';
const COVER_3 = 'https://snappbundlestorage.blob.core.windows.net/app-assets/1797448413481-rjt5p4/art/book_cover_3.jpg';

const SEED: LibraryState = {
  collections: [
    { id: 'sample-col-1', name: 'Приключения', createdAt: 1700000000000 },
    { id: 'sample-col-2', name: 'Любимые истории', createdAt: 1700000001000 },
  ],
  books: [
    {
      id: 'sample-book-1',
      title: 'Тени старого маяка',
      collectionId: 'sample-col-1',
      kind: 'sample',
      coverUri: COVER_1,
      pageCount: 1,
      createdAt: 1700000002000,
    },
    {
      id: 'sample-book-2',
      title: 'Дорога к краю света',
      collectionId: 'sample-col-1',
      kind: 'sample',
      coverUri: COVER_2,
      pageCount: 1,
      createdAt: 1700000003000,
    },
    {
      id: 'sample-book-3',
      title: 'Сад бумажных птиц',
      collectionId: 'sample-col-2',
      kind: 'sample',
      coverUri: COVER_3,
      pageCount: 1,
      createdAt: 1700000004000,
    },
  ],
  history: [],
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LibraryState>({ collections: [], books: [], history: [] });
  const [loaded, setLoaded] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.collections) && Array.isArray(parsed.books)) {
            const books: Book[] = await Promise.all(
              parsed.books.map(async (b: Book) => {
                if (b.kind !== 'local') return b;
                try {
                  const s = await scanBook(b.id);
                  const coverUri = s.cover
                    ? bookBzDir(b.id) + s.cover
                    : s.pages.length
                      ? bookBzDir(b.id) + s.pages[0]
                      : b.coverUri;
                  return { ...b, pageCount: s.pageCount, coverUri };
                } catch {
                  return b;
                }
              })
            );
            if (active) {
              setState({
                collections: parsed.collections,
                books,
                history: Array.isArray(parsed.history) ? parsed.history : [],
              });
              setLoaded(true);
            }
            return;
          }
        }
      } catch {
        /* fall through to seed */
      }
      if (active) {
        setState(SEED);
        setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, loaded]);

  const createCollection = useCallback((name: string): Collection | null => {
    const clean = name.trim();
    if (!clean) return null;
    const col: Collection = { id: makeId(), name: clean, createdAt: Date.now() };
    setState((prev) => ({ ...prev, collections: [...prev.collections, col] }));
    return col;
  }, []);

  const deleteCollection = useCallback((id: string) => {
    const cur = stateRef.current;
    const doomed = cur.books.filter((b) => b.collectionId === id);
    const doomedIds = new Set(doomed.map((b) => b.id));
    doomed.forEach((b) => {
      if (b.kind === 'local') removeBookFolder(b.id);
    });
    setState((prev) => ({
      collections: prev.collections.filter((c) => c.id !== id),
      books: prev.books.filter((b) => b.collectionId !== id),
      history: prev.history.filter((h) => !doomedIds.has(h.bookId)),
    }));
  }, []);

  const addBook = useCallback(
    (input: { id: string; title: string; collectionId: string; pageCount: number }) => {
      const book: Book = {
        id: input.id,
        title: input.title,
        collectionId: input.collectionId,
        kind: 'local',
        pageCount: input.pageCount,
        createdAt: Date.now(),
      };
      setState((prev) => ({ ...prev, books: [...prev.books, book] }));
    },
    []
  );

  const updateBook = useCallback((id: string, patch: Partial<Book>) => {
    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const removeBook = useCallback((id: string) => {
    const cur = stateRef.current;
    const book = cur.books.find((b) => b.id === id);
    if (book?.kind === 'local') removeBookFolder(id);
    setState((prev) => ({
      ...prev,
      books: prev.books.filter((b) => b.id !== id),
      history: prev.history.filter((h) => h.bookId !== id),
    }));
  }, []);

  const recordHistory = useCallback((entry: Omit<HistoryEntry, 'readAt'>) => {
    setState((prev) => {
      const item: HistoryEntry = { ...entry, readAt: Date.now() };
      return {
        ...prev,
        history: [item, ...prev.history.filter((h) => h.bookId !== entry.bookId)],
      };
    });
  }, []);

  const removeHistory = useCallback((bookId: string) => {
    setState((prev) => ({ ...prev, history: prev.history.filter((h) => h.bookId !== bookId) }));
  }, []);

  const value: LibraryContextValue = {
    collections: state.collections,
    books: state.books,
    history: state.history,
    loaded,
    createCollection,
    deleteCollection,
    addBook,
    updateBook,
    removeBook,
    recordHistory,
    removeHistory,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}
