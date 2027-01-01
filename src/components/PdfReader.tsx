'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Link2,
  Lock,
  Maximize2,
  Minimize2,
  RotateCw,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LessonItem } from '@/lib/types';

interface PdfReaderProps {
  lesson: LessonItem;
  isDone: boolean;
  isFav: boolean;
  onToggleDone: () => void;
  onToggleFav: () => void;
  onClose?: () => void;
  fullPage?: boolean;
}

export function PdfReader({
  lesson,
  isDone,
  isFav,
  onToggleDone,
  onToggleFav,
  onClose,
  fullPage = false,
}: PdfReaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.2);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfDocRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPdf() {
      setLoading(true);
      setError(null);
      setCurrentPage(1);
      setNumPages(0);

      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadingTask = pdfjsLib.getDocument({
          url: `/api/file/${encodeURIComponent(lesson.id)}?kind=pdf`,
          withCredentials: false,
        });

        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'ไม่สามารถเปิดไฟล์ PDF ได้');
          setLoading(false);
        }
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy?.();
        pdfDocRef.current = null;
      }
    };
  }, [lesson.id]);

  useEffect(() => {
    let cancelled = false;

    async function renderPages() {
      const doc = pdfDocRef.current;
      const container = containerRef.current;
      if (!doc || !container || numPages === 0) return;

      container.innerHTML = '';

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        if (cancelled) return;
        const page = await doc.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerWidth = Math.max(container.clientWidth - 32, 280);
        const fitScale = Math.min(containerWidth / baseViewport.width, 1.8);
        const effectiveScale = fitScale * scale;
        const viewport = page.getViewport({ scale: effectiveScale });

        const wrapper = document.createElement('div');
        wrapper.className = 'relative bg-white shadow-md rounded-lg overflow-hidden border border-slate-200/80';
        wrapper.dataset.page = String(pageNum);

        const canvas = document.createElement('canvas');
        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.className = 'block select-none';

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
        await page.render({
          canvasContext: ctx,
          viewport,
          transform,
          canvas,
        }).promise;

        const badge = document.createElement('div');
        badge.className =
          'absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/70 text-white text-[11px] pointer-events-none';
        badge.textContent = `${pageNum} / ${numPages}`;

        wrapper.appendChild(canvas);
        wrapper.appendChild(badge);
        container.appendChild(wrapper);
      }
    }

    renderPages();
    return () => {
      cancelled = true;
    };
  }, [numPages, scale, isFullscreen]);

  const scrollToPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(pageNum, numPages));
    setCurrentPage(clamped);
    const el = containerRef.current?.querySelector(`[data-page="${clamped}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
            <span className="truncate">{lesson.topicName}</span>
            <span>/</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
              {lesson.docType}
            </span>
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">
            {lesson.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden lg:inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Lock className="w-3 h-3" />
            อ่านบนเว็บเท่านั้น
          </span>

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
            <span>{isDone ? 'อ่านแล้ว' : 'เช็คอ่านแล้ว'}</span>
          </button>

          <button
            onClick={handleShare}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            title="คัดลอกลิงก์แชร์บทเรียนนี้"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{copied ? 'คัดลอกแล้ว!' : 'แชร์'}</span>
          </button>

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
              title="ปิดหน้าต่างอ่าน"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* PDF Controls Toolbar */}
      <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => scrollToPage(currentPage - 1)}
            disabled={currentPage <= 1 || numPages === 0}
            className="p-1.5 rounded-md border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-medium text-slate-700 tabular-nums">
            หน้า {numPages > 0 ? currentPage : '-'} / {numPages || '-'}
          </span>
          <button
            onClick={() => scrollToPage(currentPage + 1)}
            disabled={currentPage >= numPages || numPages === 0}
            className="p-1.5 rounded-md border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
            title="ซูมออก"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center font-medium text-slate-700 tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
            title="ซูมเข้า"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* PDF Canvas Scroll Area */}
      <div
        className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6"
        onContextMenu={(e) => e.preventDefault()}
      >
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
            <RotateCw className="w-6 h-6 animate-spin text-blue-600" />
            <span>กำลังโหลดเอกสาร PDF...</span>
          </div>
        )}

        {error && (
          <div className="max-w-md mx-auto mt-12 p-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm text-center space-y-2">
            <div className="font-bold">ไม่สามารถเปิดเอกสารได้</div>
            <div className="text-xs opacity-80">{error}</div>
          </div>
        )}

        <div
          ref={containerRef}
          className={`flex flex-col items-center gap-4 ${loading || error ? 'hidden' : ''}`}
        />
      </div>
    </div>
  );
}
