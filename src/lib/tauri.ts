/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

/**
 * 現在の実行環境が Tauri デスクトップランタイムかどうかを判定します。
 */
export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Tauri バックエンドの IPC コマンドを呼び出します。
 */
export function invokeCommand<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

/**
 * 起動初期化完了後にメインウィンドウを表示します。
 */
export async function showMainWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await getCurrentWebviewWindow().show();
  } catch (e) {
    console.error('Failed to show main window via Tauri API:', e);
  }
}

/**
 * メインウィンドウを最小化します。
 */
export async function minimizeMainWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await getCurrentWebviewWindow().minimize();
  } catch (e) {
    console.error('Failed to minimize window via Tauri API:', e);
  }
}

/**
 * メインウィンドウを閉じます。
 */
export async function closeMainWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await getCurrentWebviewWindow().close();
  } catch (e) {
    console.error('Failed to close window via Tauri API:', e);
  }
}
