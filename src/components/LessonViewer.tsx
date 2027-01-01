'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Maximize2,
  Minimize2,
  Star,
  X,
} from 'lucide-react';
import { LessonItem } from '@/lib/types';
import { PdfReader } from './PdfReader';

interface LessonViewerProps {
  lesson: LessonItem;
  isDone: boolean;
  isFav: boolean;
  onToggleDone: () => void;
  onToggleFav: () => void;
  onClose?: () => void;
  fullPage?: boolean;
}

export function LessonViewer(props: LessonViewerProps) {
  const { lesson, isDone, isFav, onToggleDone, onToggleFav, onClose, fullPage = false } = props;
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (lesson.fileKind === 'pdf') {
    return <PdfReader {...props} />;
  }

  const fileUrl = `/api/file/${encodeURIComponent(lesson.id)}?kind=html`;

  const handleShare = async () => {
    const url = `${window.location.origin}/lesson/${encodeURIComponent(lesson.id)}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`flex flex-col bg-white text-slate-900 ${
        isFullscreen
          ? 'fixed inset-0 z-50'
          : fullPage
            ? 'h-screen w-full'
            : 'h-full w-full'
      }`}
    >
      {/* Top Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="font-medium text-slate-700">{lesson.subjectName}</span>
            <span>/</span>
            <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 font-medium">
              {lesson.docType}
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
              <Globe className="w-3 h-3" />
              Interactive HTML
            </span>
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">
            {lesson.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onToggleFav}
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
              isFav
                ? 'bg-amber-50 border-amber-300 text-amber-600'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title="บันทึก Bookmark"
          >
            <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} />
          </button>

          <button
            onClick={onToggleDone}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              isDone
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isDone ? 'ทำแล้ว' : 'เช็คทำแล้ว'}</span>
          </button>

          <button
            onClick={handleShare}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            title="คัดลอกลิงก์แชร์บทเรียนนี้"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{copied ? 'คัดลอกแล้ว!' : 'แชร์'}</span>
          </button>

          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="เปิดในแท็บใหม่"
          >
            <ExternalLink className="w-4 h-4" />
          </a>

          {!fullPage && (
            <button
              onClick={() => setIsFullscreen((v) => !v)}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title={isFullscreen ? 'ย่อหน้าต่าง' : 'ขยายเต็มจอ'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
              title="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Interactive HTML Frame */}
      <div className="flex-1 bg-slate-50 min-h-0">
        <iframe
          key={lesson.id}
          src={fileUrl}
          title={lesson.title}
          className="w-full h-full border-0 bg-white"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      </div>
    </div>
  );
}
