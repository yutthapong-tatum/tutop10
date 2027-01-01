'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { LessonItem } from '@/lib/types';
import { LessonViewer } from './LessonViewer';

const STORAGE_DONE_KEY = 'tutop10_done_ids_v1';
const STORAGE_FAV_KEY = 'tutop10_fav_ids_v1';

export function LessonStandaloneClient({ lesson }: { lesson: LessonItem }) {
  const [doneIds, setDoneIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const saved = localStorage.getItem(STORAGE_DONE_KEY);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [favIds, setFavIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const saved = localStorage.getItem(STORAGE_FAV_KEY);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleDone = () => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(lesson.id)) next.delete(lesson.id);
      else next.add(lesson.id);
      localStorage.setItem(STORAGE_DONE_KEY, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  const toggleFav = () => {
    setFavIds((prev) => {
      const next = new Set(prev);
      if (next.has(lesson.id)) next.delete(lesson.id);
      else next.add(lesson.id);
      localStorage.setItem(STORAGE_FAV_KEY, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  return (
    <div className="h-screen w-full flex flex-col bg-white">
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs shrink-0">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-slate-700 hover:text-blue-600 font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับไปหน้าคลังบทเรียนทั้งหมด</span>
        </Link>
      </div>
      <div className="flex-1 min-h-0">
        <LessonViewer
          lesson={lesson}
          isDone={doneIds.has(lesson.id)}
          isFav={favIds.has(lesson.id)}
          onToggleDone={toggleDone}
          onToggleFav={toggleFav}
          fullPage
        />
      </div>
    </div>
  );
}
