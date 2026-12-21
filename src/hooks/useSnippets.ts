import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Snippet, ActiveTab, SortCriterion } from '../types';
import { DEFAULT_SNIPPETS, generateMockSnippets } from '../utils';
import {
  isTauriEnv,
  invokeCommand,
  showMainWindow,
  minimizeMainWindow,
  closeMainWindow,
} from '../lib/tauri';

/**
 * アプリ内通知トーストの通知要素構造。
 */
interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}

/**
 * カラーテーマ設定（'light' | 'dark' | 'system'）。
 */
export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * スニペットデータの一元管理・Tauri IPC連携・永続化・カラーテーマ設定を行うメインカスタムフック。
 *
 * @returns スニペット操作用ステートおよびアクション関数オブジェクト
 */
export function useSnippets() {
  const [isTauri] = useState(() => isTauriEnv());
  const [isLoaded, setIsLoaded] = useState(false);
  const [snippetsSyncVersion, setSnippetsSyncVersion] = useState(0);

  const toastTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSnippetsRef = useRef<Snippet[] | null>(null);
  const debounceNextSaveRef = useRef(false);
  const skipNextSaveRef = useRef(false);

  const addToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Math.random().toString(36).slice(2, 11);
    setToasts(prev => [...prev, { id, message, type }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(timer);
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
    toastTimersRef.current.add(timer);
  }, []);

  const persistSnippets = useCallback(
    async (data: Snippet[]) => {
      if (isTauri) {
        try {
          await invokeCommand('save_snippets', { snippets: data, encrypt: true });
          setSnippetsSyncVersion(v => v + 1);
        } catch (e) {
          console.error('Failed to save snippets to Rust backend:', e);
          addToast('バックエンドへのデータ保存に失敗しました。', 'error');
        }
      } else {
        localStorage.setItem('snippets_db', JSON.stringify(data));
      }
    },
    [isTauri, addToast]
  );

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSnippetsRef.current;
    pendingSnippetsRef.current = null;
    if (pending) {
      await persistSnippets(pending);
    }
  }, [persistSnippets]);

  // アンマウント時のタイマー掃除と保留保存のフラッシュ
  useEffect(() => {
    const toastTimers = toastTimersRef.current;
    return () => {
      toastTimers.forEach(timer => clearTimeout(timer));
      toastTimers.clear();
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const pending = pendingSnippetsRef.current;
      pendingSnippetsRef.current = null;
      if (pending) {
        if (isTauri) {
          void invokeCommand('save_snippets', { snippets: pending, encrypt: true });
        } else {
          localStorage.setItem('snippets_db', JSON.stringify(pending));
        }
      }
    };
  }, [isTauri]);

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('theme_mode');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
      const savedOld = localStorage.getItem('theme_dark_mode');
      if (savedOld === 'true') return 'dark';
    } catch {}
    return 'system';
  });

  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  useEffect(() => {
    localStorage.setItem('theme_mode', themeMode);

    const applyTheme = () => {
      let isDark = false;
      if (themeMode === 'dark') {
        isDark = true;
      } else if (themeMode === 'light') {
        isDark = false;
      } else {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      setIsDarkMode(isDark);
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme();

    if (themeMode === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = (e: MediaQueryListEvent) => {
        setIsDarkMode(e.matches);
        if (e.matches) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      };
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [themeMode]);

  const [snippets, setSnippets] = useState<Snippet[]>(DEFAULT_SNIPPETS);

  // 起動時のJSONロード処理と初期化完了後のウィンドウ表示
  useEffect(() => {
    const loadInitialData = async () => {
      if (isTauri) {
        try {
          const data = await invokeCommand<Snippet[]>('load_snippets');
          if (Array.isArray(data)) {
            skipNextSaveRef.current = true;
            setSnippets(data);
            setSnippetsSyncVersion(v => v + 1);
          }
        } catch (e) {
          console.error('Failed to load snippets from Rust backend:', e);
          addToast('バックエンドからのデータロードに失敗しました。', 'error');
        }
      } else {
        try {
          const saved = localStorage.getItem('snippets_db');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
              skipNextSaveRef.current = true;
              setSnippets(parsed);
              setIsLoaded(true);
              return;
            }
          }
        } catch (e) {
          console.error('Failed to load snippets database from localStorage:', e);
        }
        skipNextSaveRef.current = true;
        setSnippets(DEFAULT_SNIPPETS);
      }
      setIsLoaded(true);
      await showMainWindow();
    };

    void loadInitialData();
  }, [isTauri, addToast]);

  // JSON保存処理（コピー回数更新時のみ300msデバウンス、構造変更は即時同期保存）
  useEffect(() => {
    if (!isLoaded) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    if (debounceNextSaveRef.current) {
      debounceNextSaveRef.current = false;
      pendingSnippetsRef.current = snippets;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        const data = pendingSnippetsRef.current;
        pendingSnippetsRef.current = null;
        if (data) {
          void persistSnippets(data);
        }
      }, 300);
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSnippetsRef.current = null;
    void persistSnippets(snippets);
  }, [snippets, isLoaded, persistSnippets]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('list');
  const [selectedSnippetId, setSelectedSnippetId] = useState<number | undefined>(undefined);
  const [selectedMergeIds, setSelectedMergeIds] = useState<number[]>([]);
  const [compareIds, setCompareIds] = useState<{ idA?: number; idB?: number }>({});

  const [sortCriterion, setSortCriterion] = useState<SortCriterion>(() => {
    try {
      const saved = localStorage.getItem('snippets_sort_criterion');
      return (saved as SortCriterion) || 'updated_at_desc';
    } catch {
      return 'updated_at_desc';
    }
  });

  useEffect(() => {
    localStorage.setItem('snippets_sort_criterion', sortCriterion);
  }, [sortCriterion]);

  const [queryTimeMs, setQueryTimeMs] = useState<number>(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const handleCloseApp = useCallback(async () => {
    await flushPendingSave();
    await closeMainWindow();
  }, [flushPendingSave]);

  const handleMinimizeApp = useCallback(async () => {
    await minimizeMainWindow();
  }, []);

  const nextId = useMemo(
    () => snippets.reduce((max, s) => Math.max(max, s.id), 1000) + 1,
    [snippets]
  );

  const handleCopyText = useCallback(
    async (text: string, label: string, id?: number | number[]) => {
      let success = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          success = true;
        }
      } catch (err) {
        console.warn('Modern Clipboard API failed, attempting fallback.', err);
      }

      if (!success) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        try {
          success = document.execCommand('copy');
        } catch (err) {
          console.error('Fallback clipboard copy failed:', err);
        }
        textarea.remove();
      }

      if (success) {
        addToast(`「${label.length > 15 ? label.slice(0, 15) + '...' : label}」をクリップボードにコピーしました！`, 'success');

        if (id !== undefined) {
          const ids = Array.isArray(id) ? id : [id];
          debounceNextSaveRef.current = true;
          setSnippets(prev =>
            prev.map(item => {
              if (ids.includes(item.id)) {
                const charCount = item.content.length;
                const savedSec = Math.round(charCount * 0.3);
                return {
                  ...item,
                  copyCount: (item.copyCount || 0) + 1,
                  savedTimeSec: (item.savedTimeSec || 0) + savedSec,
                };
              }
              return item;
            })
          );
        }
      } else {
        addToast('コピーに失敗しました。ブラウザのアクセス権限を確認してください。', 'error');
      }
    },
    [addToast]
  );

  const handleSaveSnippet = (formData: Omit<Snippet, 'createdAt' | 'updatedAt' | 'isDeleted'> & { id?: number }) => {
    const now = new Date().toISOString();

    if (formData.id) {
      setSnippets(prev =>
        prev.map(item => {
          if (item.id === formData.id) {
            return {
              ...item,
              title: formData.title,
              content: formData.content,
              description: formData.description,
              tags: formData.tags,
              updatedAt: now,
            };
          }
          return item;
        })
      );
      addToast('定型文を更新しました。', 'success');
    } else {
      const newSnippet: Snippet = {
        id: nextId,
        title: formData.title,
        content: formData.content,
        description: formData.description || '',
        tags: formData.tags || [],
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
        isPinned: false,
        copyCount: 0,
        savedTimeSec: 0,
      };
      setSnippets(prev => [newSnippet, ...prev]);
      addToast('新規定型文を登録しました。', 'success');
    }

    setActiveTab('list');
    setSelectedSnippetId(undefined);
  };

  const handleSoftDeleteSnippet = (id: number) => {
    setSnippets(prev =>
      prev.map(item => {
        if (item.id === id) {
          return {
            ...item,
            isDeleted: true,
            deletedAt: new Date().toISOString(),
          };
        }
        return item;
      })
    );
    addToast('定型文を削除し、ゴミ箱（過去ログ）に移動しました。', 'info');
    setActiveTab('list');
    setSelectedSnippetId(undefined);
  };

  const handleRestoreSnippet = (id: number) => {
    setSnippets(prev =>
      prev.map(item => {
        if (item.id === id) {
          const { deletedAt: _deletedAt, ...rest } = item;
          return {
            ...rest,
            isDeleted: false,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      })
    );
    addToast('定型文をアーカイブから元通りに復元しました！', 'success');
    setActiveTab('list');
    setSelectedSnippetId(undefined);
  };

  const handleHardDeleteSnippet = (id: number) => {
    setSnippets(prev => prev.filter(item => item.id !== id));
    addToast('定型文をデータベースから永久削除しました。', 'error');
    setActiveTab('list');
    setSelectedSnippetId(undefined);
  };

  const handleBulkSoftDeleteSnippets = (ids: number[]) => {
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    setSnippets(prev =>
      prev.map(item => {
        if (ids.includes(item.id)) {
          return {
            ...item,
            isDeleted: true,
            deletedAt: now,
          };
        }
        return item;
      })
    );
    addToast(`${ids.length}件の定型文をまとめてゴミ箱に移動しました。`, 'info');
  };

  const handleBulkRestoreSnippets = (ids: number[]) => {
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    setSnippets(prev =>
      prev.map(item => {
        if (ids.includes(item.id)) {
          const { deletedAt: _deletedAt, ...rest } = item;
          return {
            ...rest,
            isDeleted: false,
            updatedAt: now,
          };
        }
        return item;
      })
    );
    addToast(`${ids.length}件の定型文をまとめて復元しました！`, 'success');
  };

  const handleBulkHardDeleteSnippets = (ids: number[]) => {
    if (ids.length === 0) return;
    setSnippets(prev => prev.filter(item => !ids.includes(item.id)));
    addToast(`${ids.length}件の定型文をデータベースから一括で永久削除しました。`, 'error');
  };

  const handleTogglePin = useCallback(
    (id: number) => {
      setSnippets(prev =>
        prev.map(item => {
          if (item.id === id) {
            return {
              ...item,
              isPinned: !item.isPinned,
              updatedAt: new Date().toISOString(),
            };
          }
          return item;
        })
      );
      addToast('定型文のピン留め状態を変更しました。', 'success');
    },
    [addToast]
  );

  const handleGenerateMock = async (count: number) => {
    const start = performance.now();
    const startId = Math.max(2000, nextId);
    let mockData: Snippet[] = [];
    if (isTauri) {
      try {
        mockData = await invokeCommand<Snippet[]>('generate_mock_snippets', { count, startId });
      } catch (e) {
        console.error('Failed to generate mock snippets via Rust backend:', e);
        mockData = generateMockSnippets(count, startId);
      }
    } else {
      mockData = generateMockSnippets(count, startId);
    }
    setSnippets(prev => [...prev, ...mockData]);
    const end = performance.now();
    addToast(`${count}件の検証用ダミーデータを ${(end - start).toFixed(1)}ms で追加しました！`, 'success');
  };

  const handleClearMock = () => {
    setSnippets(prev => prev.filter(item => item.id < 2000));
    addToast('検証用ダミーデータを一括削除しました。', 'info');
    setActiveTab('list');
  };

  const handleImportJSON = (newData: Snippet[]) => {
    setSnippets(newData);
    addToast('JSONデータを正常に読み込み完了。', 'success');
  };

  return {
    isTauri,
    isDarkMode,
    setIsDarkMode,
    themeMode,
    setThemeMode,
    snippets,
    snippetsSyncVersion,
    activeTab,
    setActiveTab,
    selectedSnippetId,
    setSelectedSnippetId,
    selectedMergeIds,
    setSelectedMergeIds,
    compareIds,
    setCompareIds,
    sortCriterion,
    setSortCriterion,
    queryTimeMs,
    setQueryTimeMs,
    toasts,
    nextId,
    handleCloseApp,
    handleMinimizeApp,
    handleCopyText,
    handleSaveSnippet,
    handleSoftDeleteSnippet,
    handleRestoreSnippet,
    handleHardDeleteSnippet,
    handleBulkSoftDeleteSnippets,
    handleBulkRestoreSnippets,
    handleBulkHardDeleteSnippets,
    handleTogglePin,
    handleGenerateMock,
    handleClearMock,
    handleImportJSON,
  };
}
