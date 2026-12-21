/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Info } from 'lucide-react';

export interface SnippetTooltipHandle {
  show: (text: string, x: number, y: number) => void;
  hide: () => void;
}

/**
 * マウスカーソル近傍に表示される補足説明のスマートツールチップ。
 * 座標更新は DOM transform を直接書き換えるため、マウス移動時に親やカード一覧を再レンダリングさせません。
 */
export const SnippetTooltip = forwardRef<SnippetTooltipHandle>((_, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState<string | null>(null);
  const textRef = useRef<string | null>(null);
  const posRef = useRef({ x: 0, y: 0 });

  useImperativeHandle(
    ref,
    () => ({
      show(nextText: string, x: number, y: number) {
        posRef.current.x = x;
        posRef.current.y = y;
        if (containerRef.current) {
          containerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
        if (textRef.current !== nextText) {
          textRef.current = nextText;
          setText(nextText);
        }
      },
      hide() {
        if (textRef.current !== null) {
          textRef.current = null;
          setText(null);
        }
      },
    }),
    []
  );

  if (!text) return null;

  return (
    <div
      ref={containerRef}
      style={{
        left: 0,
        top: 0,
        transform: `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`,
        willChange: 'transform',
      }}
      className="fixed z-50 pointer-events-none"
    >
      <div className="bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 text-xs px-3.5 py-2.5 rounded-xl shadow-2xl border border-slate-700/80 dark:border-slate-300/80 max-w-xs font-sans">
        <div className="flex items-center space-x-1.5 font-bold text-[11px] mb-1 text-amber-400 dark:text-amber-600 border-b border-slate-700/60 dark:border-slate-300/60 pb-1">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>補足・説明</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-200 dark:text-slate-800 break-words">{text}</p>
      </div>
    </div>
  );
});

SnippetTooltip.displayName = 'SnippetTooltip';

export default SnippetTooltip;
