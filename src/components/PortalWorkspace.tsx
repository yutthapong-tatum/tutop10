'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FileText,
  Folder,
  FolderOpen,
  Link2,
  Menu,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { LessonItem, PortalCatalog } from '@/lib/types';
import { LessonViewer } from './LessonViewer';

const STORAGE_DONE_KEY = 'tutop10_done_ids_v1';
const STORAGE_FAV_KEY = 'tutop10_fav_ids_v1';

function docTypeBadgeClass(docType: string): string {
  switch (docType.toUpperCase()) {
    case 'EXAM':
    case 'ข้อสอบ':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'MOCK':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'FLASH':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'STUDY_DECK':
    case 'สรุป':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'STUDY_SITE':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PortalWorkspace({ initialCatalog }: { initialCatalog: PortalCatalog }) {
  const [catalog, setCatalog] = useState<PortalCatalog>(initialCatalog);
  const [syncing, setSyncing] = useState(false);

  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [onlySaved, setOnlySaved] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [expandedSubjects, setExpandedSubjects] = useState<Set<string>>(
    () => new Set(initialCatalog.subjects.map((s) => s.id))
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const persistSet = (key: string, next: Set<string>) => {
    try {
      localStorage.setItem(key, JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleDone = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persistSet(STORAGE_DONE_KEY, next);
      return next;
    });
  };

  const toggleFav = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persistSet(STORAGE_FAV_KEY, next);
      return next;
    });
  };

  const copyShareLink = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const url = `${window.location.origin}/lesson/${encodeURIComponent(id)}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1600);
  };

  const handleRefresh = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/catalog?refresh=1');
      if (res.ok) {
        const next: PortalCatalog = await res.json();
        setCatalog(next);
        setExpandedSubjects(new Set(next.subjects.map((s) => s.id)));
      }
    } finally {
      setSyncing(false);
    }
  };

  const toggleSubjectExpand = (id: string) => {
    setExpandedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.lessons.filter((item) => {
      if (selectedSubject !== 'all' && item.subjectId !== selectedSubject) return false;
      if (selectedTopic !== 'all' && item.topicName !== selectedTopic) return false;
      if (selectedType !== 'all' && item.docType !== selectedType) return false;
      if (onlySaved && !favIds.has(item.id)) return false;
      if (onlyUnread && doneIds.has(item.id)) return false;
      if (q) {
        const haystack = `${item.title} ${item.fileName} ${item.subjectName} ${item.topicName} ${item.docType}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.lessons, selectedSubject, selectedTopic, selectedType, onlySaved, onlyUnread, searchQuery, favIds, doneIds]);

  const activeLesson: LessonItem | null = useMemo(
    () => catalog.lessons.find((l) => l.id === activeLessonId) ?? null,
    [catalog.lessons, activeLessonId]
  );

  const currentSubjectName =
    selectedSubject === 'all'
      ? 'ทุกวิชา'
      : catalog.subjects.find((s) => s.id === selectedSubject)?.name ?? 'วิชา';

  const doneTotal = catalog.lessons.filter((l) => doneIds.has(l.id)).length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-50 text-slate-800">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 truncate">TU PORTAL</div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  catalog.mode === 'google-drive' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {catalog.mode === 'google-drive' ? 'Google Drive Sync' : 'Demo Mode (Mock)'}
            </div>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={syncing}
          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          title="ซิงก์ข้อมูลจาก Google Drive ใหม่"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Scrollable Tree */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {/* Subjects & Topics Tree */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            คลังวิชาและบทเรียน
          </div>

          <button
            onClick={() => {
              setSelectedSubject('all');
              setSelectedTopic('all');
              setMobileMenuOpen(false);
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer ${
              selectedSubject === 'all'
                ? 'bg-slate-200/80 text-slate-900'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>ทุกวิชา (ทั้งหมด)</span>
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">{catalog.lessons.length}</span>
          </button>

          {catalog.subjects.map((subject) => {
            const isExpanded = expandedSubjects.has(subject.id);
            const isSubjectSelected = selectedSubject === subject.id && selectedTopic === 'all';
            return (
              <div key={subject.id} className="space-y-0.5">
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => toggleSubjectExpand(subject.id)}
                    className="p-1 rounded hover:bg-slate-200/70 text-slate-400 cursor-pointer"
                    aria-label="Toggle topics"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setSelectedSubject(subject.id);
                      setSelectedTopic('all');
                      setExpandedSubjects((prev) => new Set(prev).add(subject.id));
                      setMobileMenuOpen(false);
                    }}
                    className={`flex-1 text-left px-2 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer min-w-0 ${
                      isSubjectSelected
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span>{subject.icon}</span>
                      <span className="truncate">{subject.name}</span>
                    </span>
                    <span className="text-[11px] opacity-60 tabular-nums shrink-0 ml-1">
                      {subject.count}
                    </span>
                  </button>
                </div>

                {isExpanded && subject.topics.length > 0 && (
                  <div className="pl-6 space-y-0.5">
                    {subject.topics.map((topic) => {
                      const active = selectedSubject === subject.id && selectedTopic === topic;
                      return (
                        <button
                          key={topic}
                          onClick={() => {
                            setSelectedSubject(subject.id);
                            setSelectedTopic(topic);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full text-left px-2 py-1 rounded-md text-xs flex items-center gap-1.5 cursor-pointer truncate ${
                            active
                              ? 'bg-blue-50 text-blue-700 font-medium'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                          }`}
                        >
                          <Folder className="w-3 h-3 shrink-0 opacity-60" />
                          <span className="truncate">{topic}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Document Type Filter */}
        <div className="pt-3 border-t border-slate-200 space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            ประเภทเอกสาร
          </div>
          {['all', ...catalog.docTypes].map((t) => (
            <button
              key={t}
              onClick={() => {
                setSelectedType(t);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
                selectedType === t
                  ? 'bg-slate-200/80 text-slate-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span># {t === 'all' ? 'ทุกหมวดหมู่' : t}</span>
            </button>
          ))}
        </div>

        {/* Personal Filters */}
        <div className="pt-3 border-t border-slate-200 space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            ตัวกรองส่วนตัว
          </div>
          <button
            onClick={() => setOnlySaved((v) => !v)}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
              onlySaved ? 'bg-amber-50 text-amber-700 font-medium' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Star className={`w-3.5 h-3.5 ${onlySaved ? 'fill-amber-400 text-amber-500' : ''}`} />
              <span>ที่บันทึกไว้ (Bookmark)</span>
            </span>
            <span className="text-[11px] opacity-70">{favIds.size}</span>
          </button>
          <button
            onClick={() => setOnlyUnread((v) => !v)}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
              onlyUnread ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Circle className="w-3.5 h-3.5" />
              <span>เฉพาะที่ยังไม่อ่าน</span>
            </span>
          </button>
        </div>
      </div>

      {/* Footer Progress */}
      <div className="p-3 border-t border-slate-200 bg-white/70 text-xs text-slate-600 space-y-1.5">
        <div className="flex items-center justify-between">
          <span>ความคืบหน้าของคุณ</span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {doneTotal}/{catalog.lessons.length}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all"
            style={{
              width: `${catalog.lessons.length ? (doneTotal / catalog.lessons.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full flex overflow-hidden bg-white text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 lg:w-72 shrink-0 border-r border-slate-200 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl border-r border-slate-200 relative z-10">
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content + Optional Split PDF Reader */}
      <div className="flex-1 flex min-w-0 h-full">
        {/* Lesson List Pane */}
        <main
          className={`flex flex-col min-w-0 h-full ${
            activeLesson ? 'hidden lg:flex lg:w-[46%] lg:border-r lg:border-slate-200' : 'w-full'
          }`}
        >
          {/* Top Bar */}
          <header className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                  <span>Drive</span>
                  <span>/</span>
                  <span className="font-medium text-slate-700">{currentSubjectName}</span>
                  {selectedTopic !== 'all' && (
                    <>
                      <span>/</span>
                      <span className="truncate">{selectedTopic}</span>
                    </>
                  )}
                  {selectedType !== 'all' && (
                    <>
                      <span>/</span>
                      <span className="text-blue-600 font-medium">{selectedType}</span>
                    </>
                  )}
                </div>
                <h1 className="text-base font-bold text-slate-900 truncate">
                  รายการบทเรียน ({filteredLessons.length})
                </h1>
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อเรื่อง, วิชา, บท... (⌘K)"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </header>

          {/* Optional Demo / Error Banner */}
          {catalog.mode === 'mock' && (
            <div className="px-4 sm:px-6 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span>
                <strong>Demo Mode:</strong> ตอนนี้กำลังแสดงข้อมูลตัวอย่าง — ตั้งค่า{' '}
                <code className="px-1 py-0.5 rounded bg-amber-100">.env.local</code> เพื่อเชื่อมต่อ
                Google Drive จริง (ดูคู่มือใน README.md)
              </span>
              {catalog.error && (
                <span className="text-rose-700 font-medium">Drive Error: {catalog.error}</span>
              )}
            </div>
          )}

          {/* Lesson Rows */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            {filteredLessons.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-2xl">
                <FileText className="w-8 h-8 opacity-40" />
                <div className="text-sm font-medium text-slate-600">ไม่พบบทเรียนที่ตรงกับเงื่อนไข</div>
                <button
                  onClick={() => {
                    setSelectedSubject('all');
                    setSelectedTopic('all');
                    setSelectedType('all');
                    setOnlySaved(false);
                    setOnlyUnread(false);
                    setSearchQuery('');
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden bg-white">
                {filteredLessons.map((lesson) => {
                  const isActive = activeLessonId === lesson.id;
                  const isDone = doneIds.has(lesson.id);
                  const isFav = favIds.has(lesson.id);
                  const subj = catalog.subjects.find((s) => s.id === lesson.subjectId);

                  return (
                    <div
                      key={lesson.id}
                      onClick={() => setActiveLessonId(lesson.id)}
                      className={`p-3.5 sm:px-4 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        isActive ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap text-xs">
                          <span className="font-medium text-slate-600">
                            {subj?.icon ?? '📘'} {lesson.subjectName}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500 truncate max-w-[200px]">
                            {lesson.topicName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${docTypeBadgeClass(
                              lesson.docType
                            )}`}
                          >
                            {lesson.docType}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                          <span className="truncate">{lesson.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono uppercase shrink-0">
                            {lesson.fileKind}
                          </span>
                        </div>
                        {lesson.sizeBytes && (
                          <div className="text-[11px] text-slate-400">
                            {lesson.fileKind.toUpperCase()} • {formatBytes(lesson.sizeBytes)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={(e) => toggleFav(lesson.id, e)}
                          className={`p-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            isFav
                              ? 'bg-amber-50 border-amber-200 text-amber-500'
                              : 'border-transparent text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                          }`}
                          title="บันทึก Bookmark"
                        >
                          <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} />
                        </button>

                        <button
                          onClick={(e) => toggleDone(lesson.id, e)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                            isDone
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>อ่านแล้ว</span>
                            </>
                          ) : (
                            <span>อ่าน</span>
                          )}
                        </button>

                        <button
                          onClick={(e) => copyShareLink(lesson.id, e)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                          title="คัดลอกลิงก์แชร์"
                        >
                          {copiedId === lesson.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">คัดลอก</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">แชร์</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Split Lesson Viewer Pane */}
        {activeLesson && (
          <section className="flex-1 h-full min-w-0 bg-white">
            <LessonViewer
              lesson={activeLesson}
              isDone={doneIds.has(activeLesson.id)}
              isFav={favIds.has(activeLesson.id)}
              onToggleDone={() => toggleDone(activeLesson.id)}
              onToggleFav={() => toggleFav(activeLesson.id)}
              onClose={() => setActiveLessonId(null)}
            />
          </section>
        )}
      </div>
    </div>
  );
}
