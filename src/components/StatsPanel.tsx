/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Database, Zap, BarChart3, ShieldAlert, Sparkles } from 'lucide-react';
import { Snippet, SnippetStats } from '../types';
import { isTauriEnv, invokeCommand } from '../lib/tauri';

const EMPTY_STATS: SnippetStats = {
  totalCount: 0,
  activeCount: 0,
  deletedCount: 0,
  totalCopies: 0,
  totalSavedSec: 0,
  kbSize: '0.00',
  topSnippets: [],
};

/**
 * 性能メーター・アナリティクス画面コンポーネントのProps定義。
 */
interface StatsPanelProps {
  /** スニペット全件データ */
  snippets: Snippet[];
  /** Rust バックエンドへの同期完了バージョン */
  snippetsSyncVersion: number;
  /** ダミーデータ生成ハンドラー */
  onGenerateMock: (count: number) => void;
  /** ダミーデータクリーンアップハンドラー */
  onClearMock: () => void;
  /** 直近のクエリ実行時間（ミリ秒） */
  queryTimeMs: number;
}

/**
 * データベース診断、使用統計アナリティクス、ベンチマークテスト、およびダミーデータ負荷検証を提供する画面。
 */
export default function StatsPanel({
  snippets,
  snippetsSyncVersion,
  onGenerateMock,
  onClearMock,
  queryTimeMs,
}: StatsPanelProps) {
  const isTauri = useMemo(() => isTauriEnv(), []);
  const [benchmarking, setBenchmarking] = useState(false);
  const [benchTime, setBenchTime] = useState<number | null>(null);

  // ブラウザ環境向けフォールバック計算（Tauri 環境では JS 側の二重計算を完全スキップ）
  const fallbackStats = useMemo<SnippetStats | null>(() => {
    if (isTauri) return null;
    const totalCount = snippets.length;
    const activeCount = snippets.filter(s => !s.isDeleted).length;
    const deletedCount = snippets.filter(s => s.isDeleted).length;
    const serializedSize = JSON.stringify(snippets).length;
    const kbSize = (serializedSize / 1024).toFixed(2);
    const totalCopies = snippets.reduce((sum, s) => sum + (s.copyCount || 0), 0);
    const totalSavedSec = snippets.reduce((sum, s) => sum + (s.savedTimeSec || 0), 0);

    const topSnippets = [...snippets]
      .filter(s => (s.copyCount || 0) > 0)
      .sort((a, b) => (b.copyCount || 0) - (a.copyCount || 0))
      .slice(0, 3)
      .map(s => ({
        id: s.id,
        title: s.title,
        copyCount: s.copyCount || 0,
        savedTimeSec: s.savedTimeSec || 0,
      }));

    return {
      totalCount,
      activeCount,
      deletedCount,
      totalCopies,
      totalSavedSec,
      kbSize,
      topSnippets,
    };
  }, [isTauri, snippets]);

  const [stats, setStats] = useState<SnippetStats>(() => fallbackStats ?? EMPTY_STATS);

  useEffect(() => {
    if (!isTauri) {
      if (fallbackStats) setStats(fallbackStats);
      return;
    }

    let isMounted = true;
    const fetchStats = async () => {
      try {
        const res = await invokeCommand<SnippetStats>('get_snippet_stats');
        if (isMounted) {
          setStats(res);
        }
      } catch (e) {
        console.error('Failed to get snippet stats via Rust backend:', e);
      }
    };
    void fetchStats();
    return () => {
      isMounted = false;
    };
  }, [isTauri, snippetsSyncVersion, fallbackStats]);

  const formatSavedTime = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}時間 ${minutes}分 ${seconds}秒`;
    } else if (minutes > 0) {
      return `${minutes}分 ${seconds}秒`;
    } else {
      return `${seconds}秒`;
    }
  };

  // ベンチマーク機能: Rustバックエンドで100回試行平均を計測
  const runBenchmark = async () => {
    setBenchmarking(true);
    if (isTauri) {
      try {
        const res = await invokeCommand<number>('benchmark_search');
        setBenchTime(res);
        setBenchmarking(false);
        return;
      } catch (e) {
        console.error('Failed to run benchmark via Rust backend:', e);
      }
    }

    setTimeout(() => {
      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        snippets.filter(s => 
          (s.title.toLowerCase().includes('自動生成') || s.content.includes('〇〇')) &&
          s.tags.some(t => t.includes('ビジネス') || t.includes('開発'))
        );
      }
      const end = performance.now();
      setBenchTime(Number(((end - start) / 100).toFixed(4)));
      setBenchmarking(false);
    }, 50);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 p-6 max-w-4xl mx-auto" id="stats-panel-root">
      {/* UPDATE 2026-06-30: 診断器カードをダークモード（dark:bg-slate-900 dark:border-slate-800）に対応 */}
      {/* UPDATE 2026-06-30: 区切り境界線をダークモードに対応 */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-6">
        <div className="flex items-center space-x-3">
          {/* UPDATE 2026-06-30: アイコン背景をダークモードに対応 */}
          <div className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg">
            <Database className="w-5 h-5" id="stats-db-icon" />
          </div>
          <div>
            {/* UPDATE 2026-06-30: タイトル色をダークモード（dark:text-slate-100）に対応 */}
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 font-sans" id="stats-title">データベース・パフォーマンス診断器</h2>
            {/* UPDATE 2026-06-30: サブタイトルをダークモード（dark:text-slate-400）に対応 */}
            <p className="text-xs text-slate-500 dark:text-slate-400 font-sans" id="stats-sub">JSON/DBの読込速度・容量計測と大量データ検証</p>
          </div>
        </div>
        {/* UPDATE 2026-06-30: バッジをダークモードに対応 */}
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40">
          <Zap className="w-3 h-3 mr-1" />
          現在最適化済み
        </span>
      </div>

      {/* Analytics Section */}
      <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-5 border border-slate-100 dark:border-slate-800 mb-6" id="stats-analytics">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2 mb-3 font-sans">
          <BarChart3 className="w-4 h-4 text-indigo-500" />
          <span>📈 使用統計 (アナリティクス)</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-400 font-sans">総コピー回数</div>
            <div className="text-xl font-bold text-slate-700 dark:text-slate-200 mt-1 font-mono">{stats.totalCopies} 回</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-400 font-sans">累計短縮（節約）時間</div>
            <div className="text-xl font-bold text-slate-700 dark:text-slate-200 mt-1 font-mono">{formatSavedTime(stats.totalSavedSec)}</div>
            <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">※1文字あたり0.3秒のタイピング時間を想定</div>
          </div>
        </div>
        
        <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
          <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 font-sans">よく使う定型文トップ3</h4>
          {stats.topSnippets.length > 0 ? (
            <div className="space-y-2">
              {stats.topSnippets.map((s, index) => (
                <div key={s.id} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-0 last:pb-0">
                  <div className="flex items-center space-x-2 truncate">
                    <span className="font-bold text-indigo-500 font-mono w-4">{index + 1}.</span>
                    <span className="truncate font-sans font-medium">{s.title}</span>
                  </div>
                  <div className="shrink-0 text-slate-500 dark:text-slate-400 text-[11px] font-mono">
                    {s.copyCount}回コピー (短縮: {formatSavedTime(s.savedTimeSec || 0)})
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400 text-center py-2 font-sans">まだコピーされた定型文はありません。</div>
          )}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6" id="stats-grid">
        {/* UPDATE 2026-06-30: 各メトリクスカードをダークモード（dark:bg-slate-950 dark:border-slate-800）に対応 */}
        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-400 font-sans">総定型文数 (レコード数)</div>
          <div className="text-2xl font-bold text-slate-700 dark:text-slate-100 mt-1 font-mono">{stats.totalCount} <span className="text-sm font-normal text-slate-400">件</span></div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            有効: {stats.activeCount} / 削除済: {stats.deletedCount}
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-400 font-sans">推測ファイルサイズ (JSON)</div>
          <div className="text-2xl font-bold text-slate-700 dark:text-slate-100 mt-1 font-mono">{stats.kbSize} <span className="text-sm font-normal text-slate-400">KB</span></div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            ブラウザ容量上限: 約 5,000 KB (5MB)
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-400 font-sans">直近の検索クエリ速度</div>
          <div className="text-2xl font-bold text-slate-700 dark:text-slate-100 mt-1 font-mono">
            {queryTimeMs < 0.1 ? '< 0.1' : queryTimeMs.toFixed(2)} <span className="text-sm font-normal text-slate-400">ms</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center">
            <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5"></span>
            超高速 (推奨: 16ms以内)
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-400 font-sans">100回試行平均検索速度</div>
          <div className="text-2xl font-bold text-slate-700 dark:text-slate-100 mt-1 font-mono">
            {benchTime !== null ? `${benchTime} ms` : '未計測'}
          </div>
          {/* UPDATE 2026-06-30: リンク文字色をダークモード（dark:text-indigo-400 dark:hover:text-indigo-300）に対応 */}
          <button
            onClick={runBenchmark}
            disabled={benchmarking}
            className="text-[11px] text-blue-600 dark:text-indigo-400 hover:text-blue-700 dark:hover:text-indigo-300 font-medium mt-1 underline focus:outline-none cursor-pointer"
            id="btn-run-benchmark"
          >
            {benchmarking ? '計測中...' : 'ベンチマーク実行'}
          </button>
        </div>
      </div>

      {/* Load Testing Area */}
      {/* UPDATE 2026-06-30: 負荷テストカード背景をダークモード（dark:bg-slate-950 dark:border-slate-800）に対応 */}
      <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-5 border border-slate-100 dark:border-slate-800 mb-8" id="stats-load-testing">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2 mb-2 font-sans">
          <BarChart3 className="w-4 h-4 text-indigo-500" />
          <span>大量データ負荷テスト（動作が重いかどうかの検証）</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
          「JSON保存で件数が増えると重くならないか、検索が遅くならないか」という懸念を検証するため、一時的に大量の擬似データ（ダミー定型文）を追加できます。1,000件や5,000件のデータを追加し、一覧画面でのフィルタ検索やタグ検索の速度を実際に体験してください。
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => onGenerateMock(1000)}
            className="px-3 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-xs font-medium transition cursor-pointer"
            id="btn-mock-1000"
          >
            +1,000件追加
          </button>
          <button
            onClick={() => onGenerateMock(2000)}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition cursor-pointer"
            id="btn-mock-2000"
          >
            +2,000件追加
          </button>
          <button
            onClick={() => onGenerateMock(5000)}
            className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-medium transition cursor-pointer"
            id="btn-mock-5000"
          >
            +5,000件追加
          </button>
          {/* UPDATE 2026-06-30: 一括削除ボタン背景をダークモード（dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300）に対応 */}
          <button
            onClick={onClearMock}
            disabled={!snippets.some(s => s.id >= 2000)}
            className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition cursor-pointer"
            id="btn-mock-clear"
          >
            生成したダミーデータを一括削除
          </button>
        </div>
      </div>

      {/* Architecture Guidance (JSON vs DB) */}
      {/* UPDATE 2026-06-30: 区切り境界線をダークモード（dark:border-slate-800）に対応 */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-6" id="stats-architecture-guide">
        {/* UPDATE 2026-06-30: タイトル色をダークモードに対応 */}
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center space-x-2 mb-4 font-sans">
          <ShieldAlert className="w-4 h-4 text-amber-500" />
          <span>開発計画：JSONからリレーショナルDB（SQL / Rust）への移行指標</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* UPDATE 2026-06-30: アーキテクチャガイドカードをダークモード（dark:bg-slate-950 dark:border-slate-800）に対応 */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-950">
            <div className="flex items-center space-x-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              {/* UPDATE 2026-06-30: カード内タイトルをダークモードに対応 */}
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 font-sans">1. 〜3,000件 (JSON / Local)</h4>
            </div>
            {/* UPDATE 2026-06-30: カード内テキストをダークモードに対応 */}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong>推奨構成：JSON / localStorage</strong>
              <br />
              ファイルサイズは 1MB 未満に収まり、メモリ上での検索は常に <strong className="text-emerald-600 dark:text-emerald-400 font-mono">1ms未満</strong> で完了します。インフラやバックエンドは一切不要で、動作が重くなる心配はありません。
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-950">
            <div className="flex items-center space-x-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
              {/* UPDATE 2026-06-30: カード内タイトルをダークモードに対応 */}
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 font-sans">2. 3,000〜1万件 (軽量DB / Rust)</h4>
            </div>
            {/* UPDATE 2026-06-30: カード内テキストをダークモードに対応 */}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong>推奨構成：SQLite / Rust Tauri</strong>
              <br />
              localStorage の容量制限（5MB）に近づくため、デスクトップアプリ（Rust Tauri）と埋め込み型データベース（SQLite / SQL）への移行を推奨します。インデックスにより検索速度は超高速を維持できます。
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-950">
            <div className="flex items-center space-x-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
              {/* UPDATE 2026-06-30: カード内タイトルをダークモードに対応 */}
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 font-sans">3. 1万件以上 or 複数ユーザー</h4>
            </div>
            {/* UPDATE 2026-06-30: カード内テキストをダークモードに対応 */}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong>推奨構成：PostgreSQL (Cloud SQL)</strong>
              <br />
              サーバー側でデータを一元管理し、複数端末での自動同期、チーム間での定型文共有、高度なフルテキスト検索（PGroonga等）を実装する場合の選択肢です。堅牢なトランザクションが保証されます。
            </p>
          </div>
        </div>

        {/* UPDATE 2026-06-30: アドバイス枠の背景・枠線をダークモード（dark:bg-indigo-950/20 dark:border-indigo-900/40 dark:text-indigo-300）に対応 */}
        <div className="mt-5 p-3.5 bg-blue-50 dark:bg-indigo-950/20 border border-blue-100 dark:border-indigo-900/40 rounded-xl flex items-start space-x-3 text-xs text-blue-800 dark:text-indigo-300 leading-relaxed">
          <Sparkles className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <div>
            <strong>アドバイス：</strong>
            まずは現在の <strong>JSON + LocalStorage 構成</strong> で開発をスタートし、容量が 2MB を超えたり、複数PCでの同期が必要になった段階で <strong>Tauri（Rust + SQLite）</strong> への移植を行うアプローチが、開発コストを抑えつつ最大のパフォーマンスを得られるため最もお勧めです。
          </div>
        </div>
      </div>
    </div>
  );
}
