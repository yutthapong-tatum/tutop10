import { LessonItem, PortalCatalog, SubjectSummary } from './types';

const SUBJECT_META: Record<string, { icon: string; color: string }> = {
  BIO: { icon: '🧬', color: '#16a34a' },
  CHEM: { icon: '🧪', color: '#059669' },
  EART: { icon: '🌍', color: '#0891b2' },
  ENG: { icon: '📘', color: '#d97706' },
  MATH: { icon: '📐', color: '#2563eb' },
  PHYSIC: { icon: '⚡', color: '#7c3aed' },
  SOCIAL: { icon: '🏛️', color: '#db2777' },
  THAI: { icon: '🇹🇭', color: '#e11d48' },
};

export const MOCK_LESSONS: LessonItem[] = [
  {
    id: 'mock-phys-1',
    title: 'T1_กฎอนุรักษ์พลังงานกล',
    fileName: 'T1_กฎอนุรักษ์พลังงานกล.pdf',
    fileKind: 'pdf',
    subjectId: 'subj-physic',
    subjectName: 'PHYSIC',
    topicName: 'STUDY_DECK',
    docType: 'STUDY_DECK',
    sizeBytes: 1240000,
    isMock: true,
  },
  {
    id: 'mock-phys-2',
    title: 'T1_SlideSite-บท1.5_อนุรักษ์พลังงาน',
    fileName: 'T1_SlideSite-บท1.5_อนุรักษ์พลังงาน.html',
    fileKind: 'html',
    subjectId: 'subj-physic',
    subjectName: 'PHYSIC',
    topicName: 'STUDY_SITE',
    docType: 'STUDY_SITE',
    sizeBytes: 245000,
    isMock: true,
  },
  {
    id: 'mock-phys-3',
    title: 'T1_Quiz10(Std)-บท1.5_อนุรักษ์พลังงาน',
    fileName: 'T1_Quiz10(Std)-บท1.5_อนุรักษ์พลังงาน.html',
    fileKind: 'html',
    subjectId: 'subj-physic',
    subjectName: 'PHYSIC',
    topicName: 'EXAM',
    docType: 'EXAM',
    sizeBytes: 185000,
    isMock: true,
  },
  {
    id: 'mock-phys-4',
    title: 'T1_T4_Mock1(Std)-คละบท16-19_ฟิสิกส์',
    fileName: 'T1_T4_Mock1(Std)-คละบท16-19_ฟิสิกส์.html',
    fileKind: 'html',
    subjectId: 'subj-physic',
    subjectName: 'PHYSIC',
    topicName: 'MOCK',
    docType: 'MOCK',
    sizeBytes: 310000,
    isMock: true,
  },
  {
    id: 'mock-math-1',
    title: 'T1_Limit-and-Continuity-Summary',
    fileName: 'T1_Limit-and-Continuity-Summary.pdf',
    fileKind: 'pdf',
    subjectId: 'subj-math',
    subjectName: 'MATH',
    topicName: 'STUDY_DECK',
    docType: 'STUDY_DECK',
    sizeBytes: 980000,
    isMock: true,
  },
  {
    id: 'mock-bio-1',
    title: 'T1_Cell-Organelles-Flashcards',
    fileName: 'T1_Cell-Organelles-Flashcards.html',
    fileKind: 'html',
    subjectId: 'subj-bio',
    subjectName: 'BIO',
    topicName: 'FLASH',
    docType: 'FLASH',
    sizeBytes: 160000,
    isMock: true,
  },
];

export function buildSubjectSummaries(lessons: LessonItem[]): SubjectSummary[] {
  const map = new Map<string, { id: string; name: string; topics: Set<string>; count: number }>();

  for (const l of lessons) {
    const existing = map.get(l.subjectId);
    if (existing) {
      existing.topics.add(l.docType);
      existing.count += 1;
    } else {
      map.set(l.subjectId, {
        id: l.subjectId,
        name: l.subjectName,
        topics: new Set([l.docType]),
        count: 1,
      });
    }
  }

  const palette = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#e11d48', '#0891b2'];
  const icons = ['📐', '⚡', '🧪', '📘', '🧬', '💻'];

  return Array.from(map.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'th'))
    .map((s, idx) => {
      const meta = SUBJECT_META[s.name.toUpperCase()];
      return {
        id: s.id,
        name: s.name,
        icon: meta?.icon ?? icons[idx % icons.length],
        color: meta?.color ?? palette[idx % palette.length],
        topics: Array.from(s.topics).sort((a, b) => a.localeCompare(b, 'th')),
        count: s.count,
      };
    });
}

export function buildDocTypes(lessons: LessonItem[]): string[] {
  const set = new Set<string>();
  for (const l of lessons) {
    set.add(l.docType);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'en'));
}

export function getMockCatalog(): PortalCatalog {
  return {
    mode: 'mock',
    syncedAt: new Date().toISOString(),
    subjects: buildSubjectSummaries(MOCK_LESSONS),
    docTypes: buildDocTypes(MOCK_LESSONS),
    lessons: MOCK_LESSONS,
  };
}
