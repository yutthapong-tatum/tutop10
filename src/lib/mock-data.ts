import { LessonItem, PortalCatalog, SubjectSummary } from './types';

const SUBJECT_META: Record<string, { icon: string; color: string }> = {
  คณิตศาสตร์: { icon: '📐', color: '#2563eb' },
  ฟิสิกส์: { icon: '⚡', color: '#7c3aed' },
  เคมี: { icon: '🧪', color: '#059669' },
  ภาษาอังกฤษ: { icon: '📘', color: '#d97706' },
};

export const MOCK_LESSONS: LessonItem[] = [
  {
    id: 'mock-1',
    title: 'สรุปลิมิตและความต่อเนื่อง (Limit & Continuity)',
    fileName: 'Limit-and-Continuity-Summary.pdf',
    subjectId: 'subj-math',
    subjectName: 'คณิตศาสตร์',
    topicName: 'บทที่ 1: แคลคูลัสเบื้องต้น',
    docType: 'สรุป',
    sizeBytes: 1240000,
    modifiedTime: '2026-12-28T10:00:00Z',
    isMock: true,
  },
  {
    id: 'mock-2',
    title: 'ตะลุยโจทย์อนุพันธ์และกฎลูกโซ่ 30 ข้อ',
    fileName: 'Derivatives-Practice-30.pdf',
    subjectId: 'subj-math',
    subjectName: 'คณิตศาสตร์',
    topicName: 'บทที่ 1: แคลคูลัสเบื้องต้น',
    docType: 'แบบฝึกหัด',
    sizeBytes: 890000,
    modifiedTime: '2026-12-27T14:30:00Z',
    isMock: true,
  },
  {
    id: 'mock-3',
    title: 'แนวข้อสอบกลางภาค เวกเตอร์ 3 มิติ + เฉลยละเอียด',
    fileName: 'Vector-3D-Midterm-Exam.pdf',
    subjectId: 'subj-math',
    subjectName: 'คณิตศาสตร์',
    topicName: 'บทที่ 2: เวกเตอร์ 3 มิติ',
    docType: 'ข้อสอบ',
    sizeBytes: 2150000,
    modifiedTime: '2026-12-20T09:15:00Z',
    isMock: true,
  },
  {
    id: 'mock-4',
    title: 'One-Page Summary: กฎการเคลื่อนที่ของนิวตัน',
    fileName: 'Newton-Laws-OnePage.pdf',
    subjectId: 'subj-physics',
    subjectName: 'ฟิสิกส์',
    topicName: 'บทที่ 1: กลศาสตร์และแรง',
    docType: 'สรุป',
    sizeBytes: 640000,
    modifiedTime: '2027-01-01T08:00:00Z',
    isMock: true,
  },
  {
    id: 'mock-5',
    title: 'แบบฝึกหัดวงจร RLC และการคำนวณกำลังไฟฟ้า',
    fileName: 'AC-RLC-Circuits-Exercises.pdf',
    subjectId: 'subj-physics',
    subjectName: 'ฟิสิกส์',
    topicName: 'บทที่ 2: ไฟฟ้ากระแสสลับ',
    docType: 'แบบฝึกหัด',
    sizeBytes: 1120000,
    modifiedTime: '2026-12-26T16:45:00Z',
    isMock: true,
  },
  {
    id: 'mock-6',
    title: 'ตารางเปรียบเทียบรูปร่างโมเลกุล VSEPR',
    fileName: 'VSEPR-Molecular-Geometry.pdf',
    subjectId: 'subj-chem',
    subjectName: 'เคมี',
    topicName: 'บทที่ 1: พันธะเคมี',
    docType: 'สรุป',
    sizeBytes: 780000,
    modifiedTime: '2026-12-25T11:20:00Z',
    isMock: true,
  },
  {
    id: 'mock-7',
    title: 'คลังข้อสอบคำนวณ pH และ Buffer ย้อนหลัง 5 ปี',
    fileName: 'Acid-Base-Buffer-Exam-Bank.pdf',
    subjectId: 'subj-chem',
    subjectName: 'เคมี',
    topicName: 'บทที่ 2: กรด-เบส',
    docType: 'ข้อสอบ',
    sizeBytes: 3100000,
    modifiedTime: '2026-12-18T13:00:00Z',
    isMock: true,
  },
  {
    id: 'mock-8',
    title: '12 Tenses & Passive Voice สรุปครบในแผ่นเดียว',
    fileName: '12-Tenses-Passive-Summary.pdf',
    subjectId: 'subj-eng',
    subjectName: 'ภาษาอังกฤษ',
    topicName: 'Grammar Mastery',
    docType: 'สรุป',
    sizeBytes: 540000,
    modifiedTime: '2026-12-31T19:00:00Z',
    isMock: true,
  },
  {
    id: 'mock-9',
    title: 'Practice Pack: Inference & Main Idea',
    fileName: 'Reading-Inference-Practice.pdf',
    subjectId: 'subj-eng',
    subjectName: 'ภาษาอังกฤษ',
    topicName: 'Reading Comprehension',
    docType: 'แบบฝึกหัด',
    sizeBytes: 1450000,
    modifiedTime: '2026-12-24T12:10:00Z',
    isMock: true,
  },
];

export function buildSubjectSummaries(lessons: LessonItem[]): SubjectSummary[] {
  const map = new Map<string, { id: string; name: string; topics: Set<string>; count: number }>();

  for (const l of lessons) {
    const existing = map.get(l.subjectId);
    if (existing) {
      existing.topics.add(l.topicName);
      existing.count += 1;
    } else {
      map.set(l.subjectId, {
        id: l.subjectId,
        name: l.subjectName,
        topics: new Set([l.topicName]),
        count: 1,
      });
    }
  }

  const palette = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#e11d48', '#0891b2'];
  const icons = ['📐', '⚡', '🧪', '📘', '🧬', '💻'];

  return Array.from(map.values()).map((s, idx) => {
    const meta = SUBJECT_META[s.name];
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

export function getMockCatalog(): PortalCatalog {
  return {
    mode: 'mock',
    syncedAt: new Date().toISOString(),
    subjects: buildSubjectSummaries(MOCK_LESSONS),
    lessons: MOCK_LESSONS,
  };
}
