/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Info } from 'lucide-react';
import { Snippet, SortCriterion } from '../types';
import { isTauriEnv, invokeCommand } from '../lib/tauri';
import SnippetSearchBar from './SnippetSearchBar';
import SnippetCard, { buildHighlightRegex } from './SnippetCard';
import SnippetMultiSelectBar from './SnippetMultiSelectBar';
import SnippetTooltip, { SnippetTooltipHandle } from './SnippetTooltip';

const VIRTUAL_THRESHOLD = 150;
const ESTIMATED_CARD_HEIGHT = 116;
const VIRTUAL_OVERSCAN = 10;

/**
 * スニペット一覧画面コンポーネントのProps定義。
 */
export interface SnippetListProps {
  /** スニペットデータ全件 */
  snippets: Snippet[];
  /** Rust バックエンドへの同期完了バージョン */
  snippetsSyncVersion: number;
  /** 現在選択中のソート基準 */
  sortCriterion: SortCriterion;
  /** ソート基準変更イベントハンドラー */
  onSortCriterionChange: (criterion: SortCriterion) => void;
  /** 新規作成画面遷移ハンドラー */
  onAddSnippet: () => void;
  /** 編集画面遷移ハンドラー */
  onEditSnippet: (id: number) => void;
  /** テキストコピーハンドラー */
  onCopyText: (text: string, label: string, id?: number | number[]) => void;
  /** ピン留めトグルハンドラー */
  onTogglePin: (id: number) => void;
  /** 差分比較画面遷移ハンドラー */
  onGoToCompare: (idA?: number, idB?: number) => void;
  /** 複数マージ画面遷移ハンドラー */
  onGoToMerge: (ids: number[]) => void;
  /** パフォーマンス画面遷移ハンドラー */
  onGoToPerformance: () => void;
  /** JSONインポートハンドラー */
  onImportJSON: (data: Snippet[]) => void;
  /** クエリ処理時間記録ハンドラー */
  onRecordQueryTime: (timeMs: number) => void;
  /** 一括論理削除ハンドラー */
  onBulkSoftDelete?: (ids: number[]) => void;
  /** 一括復元ハンドラー */
  onBulkRestore?: (ids: number[]) => void;
  /** 一括完全削除ハンドラー */
  onBulkHardDelete?: (ids: number[]) => void;
}

/**
 * 定型文一覧、検索・タグクラウド・ソート・一括操作を提供するメインコンポーネント。
 */
export default function SnippetList({
  snippets,
  snippetsSyncVersion,
  sortCriterion,
  onSortCriterionChange,
  onAddSnippet,
  onEditSnippet,
  onCopyText,
  onTogglePin,
  onGoToCompare,
  onGoToMerge,
  onGoToPerformance,
  onImportJSON,
  onRecordQueryTime,
  onBulkSoftDelete,
  onBulkRestore,
  onBulkHardDelete,
}: SnippetListProps) {
  const isTauri = useMemo(() => isTauriEnv(), []);

  // ローカル（コンポーネント内）状態管理
  const [searchText, setSearchText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showDeleted, setShowDeleted] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const tooltipRef = useRef<SnippetTooltipHandle>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevSearchTextRef = useRef(searchText);

  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const handleMouseMoveSnippet = useCallback((e: React.MouseEvent, snippet: Snippet) => {
    if (!snippet.description) {
      tooltipRef.current?.hide();
      return;
    }

    const mouseX = e.clientX;
    const mouseY = e.clientY;
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;

    const tooltipWidth = 320;
    const tooltipHeight = 90;

    let x = mouseX + 14;
    let y = mouseY + 14;

    if (x + tooltipWidth > windowWidth - 16) {
      x = mouseX - tooltipWidth - 10;
    }
    if (y + tooltipHeight > windowHeight - 16) {
      y = mouseY - tooltipHeight - 10;
    }

    tooltipRef.current?.show(snippet.description, Math.max(10, x), Math.max(10, y));
  }, []);

  const handleMouseLeaveSnippet = useCallback(() => {
    tooltipRef.current?.hide();
  }, []);

  const handleToggleTag = useCallback((tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  }, []);

  const handleResetTags = useCallback(() => {
    setSelectedTags([]);
  }, []);

  // ハイライト用正規表現（searchText 変更時のみ再生成）
  const highlightRegex = useMemo(() => buildHighlightRegex(searchText), [searchText]);

  // 登録されているすべてのスニペットから一意なタグを収集する（タグクラウド表示用）
  const allTags = useMemo(() => {
    const tagsSet = new Set<string>();
    snippets.forEach(s => {
      if (!s.isDeleted || showDeleted) {
        s.tags.forEach(t => tagsSet.add(t));
      }
    });
    return Array.from(tagsSet);
  }, [snippets, showDeleted]);

  // Web 環境向けフォールバック検索（Tauri 環境では JS 側の二重計算を完全スキップ）
  const fallbackSearch = useMemo(() => {
    if (isTauri) return null;
    const start = performance.now();

    const lowerSearch = searchText.toLowerCase().trim();
    const result = snippets.filter(s => {
      if (s.isDeleted && !showDeleted) return false;

      if (selectedTags.length > 0) {
        const hasMatchingTag = selectedTags.every(t => s.tags.includes(t));
        if (!hasMatchingTag) return false;
      }

      if (lowerSearch) {
        const matchesTitle = s.title.toLowerCase().includes(lowerSearch);
        const matchesContent = s.content.toLowerCase().includes(lowerSearch);
        const matchesDesc = s.description.toLowerCase().includes(lowerSearch);
        const matchesId = s.id.toString() === lowerSearch;
        const matchesTags = s.tags.some(t => t.toLowerCase().includes(lowerSearch));
        return matchesTitle || matchesContent || matchesDesc || matchesId || matchesTags;
      }

      return true;
    });

    const sortedResult = [...result];
    sortedResult.sort((a, b) => {
      const pinA = a.isPinned ? 1 : 0;
      const pinB = b.isPinned ? 1 : 0;
      if (pinB !== pinA) {
        return pinB - pinA;
      }

      if (sortCriterion === 'updated_at_desc') {
        return b.updatedAt.localeCompare(a.updatedAt);
      } else if (sortCriterion === 'updated_at_asc') {
        return a.updatedAt.localeCompare(b.updatedAt);
      } else if (sortCriterion === 'created_at_desc') {
        return b.createdAt.localeCompare(a.createdAt);
      } else if (sortCriterion === 'title_asc') {
        return a.title.localeCompare(b.title);
      } else if (sortCriterion === 'copy_count_desc') {
        return (b.copyCount || 0) - (a.copyCount || 0);
      }
      return 0;
    });

    const end = performance.now();

    return {
      filteredSnippets: sortedResult,
      queryTime: end - start,
    };
  }, [isTauri, snippets, searchText, selectedTags, showDeleted, sortCriterion]);

  const [filteredSnippets, setFilteredSnippets] = useState<Snippet[]>(
    () => fallbackSearch?.filteredSnippets ?? []
  );

  useEffect(() => {
    if (!isTauri) {
      if (fallbackSearch) {
        setFilteredSnippets(fallbackSearch.filteredSnippets);
        onRecordQueryTime(fallbackSearch.queryTime);
      }
      return;
    }

    const searchTextChanged = prevSearchTextRef.current !== searchText;
    prevSearchTextRef.current = searchText;
    const shouldDebounce = searchTextChanged && searchText.trim().length > 0;

    let isMounted = true;
    const runSearch = async () => {
      try {
        const res = await invokeCommand<{ filteredSnippets: Snippet[]; queryTimeMs: number }>(
          'search_snippets',
          {
            searchText,
            selectedTags,
            showDeleted,
            sortCriterion,
          }
        );
        if (isMounted) {
          setFilteredSnippets(res.filteredSnippets);
          onRecordQueryTime(res.queryTimeMs);
        }
      } catch (e) {
        console.error('Failed to search snippets via Rust backend:', e);
      }
    };

    if (shouldDebounce) {
      const timer = setTimeout(() => {
        void runSearch();
      }, 150);
      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    }

    void runSearch();
    return () => {
      isMounted = false;
    };
  }, [isTauri, snippetsSyncVersion, searchText, selectedTags, showDeleted, sortCriterion, fallbackSearch, onRecordQueryTime]);

  // 仮想スクロール用コンテナサイズ監視
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setContainerHeight(el.clientHeight || 600);
    const handleResize = () => {
      setContainerHeight(el.clientHeight || 600);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (filteredSnippets.length > VIRTUAL_THRESHOLD) {
      setScrollTop(e.currentTarget.scrollTop);
    }
  }, [filteredSnippets.length]);

  const isVirtualized = filteredSnippets.length > VIRTUAL_THRESHOLD;
  const { visibleSnippets, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
    if (!isVirtualized) {
      return {
        visibleSnippets: filteredSnippets,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
      };
    }
    const startIndex = Math.max(0, Math.floor(scrollTop / ESTIMATED_CARD_HEIGHT) - VIRTUAL_OVERSCAN);
    const visibleCount = Math.ceil(containerHeight / ESTIMATED_CARD_HEIGHT) + VIRTUAL_OVERSCAN * 2;
    const endIndex = Math.min(filteredSnippets.length, startIndex + visibleCount);
    return {
      visibleSnippets: filteredSnippets.slice(startIndex, endIndex),
      topSpacerHeight: startIndex * ESTIMATED_CARD_HEIGHT,
      bottomSpacerHeight: Math.max(0, (filteredSnippets.length - endIndex) * ESTIMATED_CARD_HEIGHT),
    };
  }, [isVirtualized, filteredSnippets, scrollTop, containerHeight]);

  // 単一スニペットのコピー処理を行う関数
  const handleCopySingle = useCallback(
    (e: React.MouseEvent, snippet: Snippet) => {
      e.stopPropagation();
      void onCopyText(snippet.content, snippet.title, snippet.id);
      setCopiedId(snippet.id);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        copiedTimerRef.current = null;
        setCopiedId(null);
      }, 2000);
    },
    [onCopyText]
  );

  // 複数選択用のチェックボックス制御処理
  const handleToggleSelect = useCallback((id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  }, []);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const activeFilteredIds = useMemo(
    () => filteredSnippets.filter(s => !s.isDeleted).map(s => s.id),
    [filteredSnippets]
  );

  const isAllActiveSelected = useMemo(
    () => activeFilteredIds.length > 0 && activeFilteredIds.every(id => selectedIdSet.has(id)),
    [activeFilteredIds, selectedIdSet]
  );

  const handleSelectAll = useCallback(() => {
    if (isAllActiveSelected) {
      const activeSet = new Set(activeFilteredIds);
      setSelectedIds(prev => prev.filter(id => !activeSet.has(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...activeFilteredIds])));
    }
  }, [isAllActiveSelected, activeFilteredIds]);

  // データベース（スニペットデータ）をJSONファイルとしてエクスポート保存する関数
  const handleExportJSON = async () => {
    const jsonStr = JSON.stringify(snippets, null, 2);
    if (isTauri) {
      try {
        await invokeCommand('export_snippets_json', { jsonStr });
      } catch (err) {
        if (err !== 'Cancelled') {
          alert('エクスポートに失敗しました: ' + err);
        }
      }
    } else {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonStr);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `定型文バックアップ_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }
  };

  // JSONデータベースファイルのインポート処理を開始する関数
  const handleImportClick = async () => {
    if (isTauri) {
      try {
        const content = await invokeCommand<string>('import_snippets_json');
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          const isValid = parsed.every(item =>
            typeof item.id === 'number' &&
            typeof item.title === 'string' &&
            typeof item.content === 'string'
          );

          if (isValid) {
            onImportJSON(parsed);
          } else {
            alert('ファイルのデータ仕様が定型文フォーマットと一致しません。');
          }
        } else {
          alert('配列形式のJSONファイルを指定してください。');
        }
      } catch (err) {
        if (err !== 'Cancelled') {
          alert('インポートに失敗しました: ' + err);
        }
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          const isValid = parsed.every(item =>
            typeof item.id === 'number' &&
            typeof item.title === 'string' &&
            typeof item.content === 'string'
          );

          if (isValid) {
            onImportJSON(parsed);
            alert(`JSONファイルから ${parsed.length} 件の定型文データを正常に読み込みました。`);
          } else {
            alert('ファイルのデータ仕様が定型文フォーマットと一致しません。');
          }
        } else {
          alert('配列形式のJSONファイルを指定してください。');
        }
      } catch {
        alert('JSONファイルのパースに失敗しました。ファイルが破損していないか確認してください。');
      }
    };
    reader.readAsText(file);
    if (e.target) e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-4 sm:p-6 md:p-8 space-y-6" id="snippet-list-root">
      {/* 検索・ソート・タグ・各種コントロールツールバー */}
      <SnippetSearchBar
        searchText={searchText}
        onSearchTextChange={setSearchText}
        sortCriterion={sortCriterion}
        onSortCriterionChange={onSortCriterionChange}
        onAddSnippet={onAddSnippet}
        onExportJSON={handleExportJSON}
        onImportClick={handleImportClick}
        fileInputRef={fileInputRef}
        onFileChange={handleFileChange}
        allTags={allTags}
        selectedTags={selectedTags}
        onToggleTag={handleToggleTag}
        onResetTags={handleResetTags}
        showDeleted={showDeleted}
        onToggleShowDeleted={setShowDeleted}
        totalSnippetsCount={snippets.length}
        filteredSnippetsCount={filteredSnippets.length}
        onGoToPerformance={onGoToPerformance}
      />

      {/* メインカード一覧スクロール領域 */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto min-h-0 space-y-3.5 pr-1"
        id="list-scroll-container"
      >
        {filteredSnippets.length > 0 ? (
          <div className="space-y-3" id="snippet-cards-container">
            {/* 一覧ヘッダー（全選択チェックボックス） */}
            <div className="flex items-center justify-between px-2 text-xs text-slate-400 font-sans shrink-0">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={isAllActiveSelected}
                  onChange={handleSelectAll}
                  className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                />
                <span className="font-medium text-slate-500 dark:text-slate-400">すべて選択</span>
              </div>
              <span>定型文タイトル・補足説明</span>
              <span>作成 / 最終更新</span>
            </div>

            {topSpacerHeight > 0 && (
              <div style={{ height: `${topSpacerHeight}px` }} aria-hidden="true" />
            )}

            {/* スニペットカード一覧 */}
            {visibleSnippets.map((snippet) => (
              <SnippetCard
                key={snippet.id}
                snippet={snippet}
                isSelected={selectedIdSet.has(snippet.id)}
                highlightRegex={highlightRegex}
                isCopied={copiedId === snippet.id}
                onEditSnippet={onEditSnippet}
                onToggleSelect={handleToggleSelect}
                onCopySingle={handleCopySingle}
                onTogglePin={onTogglePin}
                onToggleTag={handleToggleTag}
                onMouseMoveSnippet={handleMouseMoveSnippet}
                onMouseLeaveSnippet={handleMouseLeaveSnippet}
              />
            ))}

            {bottomSpacerHeight > 0 && (
              <div style={{ height: `${bottomSpacerHeight}px` }} aria-hidden="true" />
            )}
          </div>
        ) : (
          /* 検索結果がゼロ件の場合の空状態カード */
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm p-12 text-center text-slate-400 flex flex-col items-center justify-center space-y-3">
            <Info className="w-12 h-12 text-slate-200 dark:text-slate-700" />
            <p className="text-sm font-sans font-medium text-slate-600 dark:text-slate-300">合致する定型文が見つかりません</p>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              入力された検索キーワードまたはタグが登録された定型文に存在しないか、削除した定型文非表示の状態で検索している可能性があります。
            </p>
            <div className="flex gap-2.5 pt-2">
              {(searchText || selectedTags.length > 0 || showDeleted) && (
                <button
                  onClick={() => {
                    setSearchText('');
                    setSelectedTags([]);
                    setShowDeleted(false);
                  }}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs rounded-lg transition cursor-pointer"
                >
                  フィルターをリセット
                </button>
              )}
              <button
                onClick={onAddSnippet}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs rounded-lg transition cursor-pointer"
              >
                新しい定型文を登録
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 複数選択時のフローティング操作バー */}
      <SnippetMultiSelectBar
        selectedIds={selectedIds}
        showDeleted={showDeleted}
        onGoToCompare={(idA, idB) => onGoToCompare(idA, idB)}
        onGoToMerge={(ids) => onGoToMerge(ids)}
        onBulkRestore={onBulkRestore}
        onBulkHardDelete={onBulkHardDelete}
        onBulkSoftDelete={onBulkSoftDelete}
        onClearSelection={() => setSelectedIds([])}
      />

      {/* 補足説明スマートツールチップ */}
      <SnippetTooltip ref={tooltipRef} />
    </div>
  );
}
