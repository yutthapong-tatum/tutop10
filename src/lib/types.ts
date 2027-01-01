export type DocType = 'สรุป' | 'แบบฝึกหัด' | 'ข้อสอบ' | 'อื่นๆ';

export interface LessonItem {
  id: string;
  title: string;
  fileName: string;
  subjectId: string;
  subjectName: string;
  topicName: string;
  docType: DocType;
  sizeBytes?: number;
  modifiedTime?: string;
  isMock?: boolean;
}

export interface SubjectSummary {
  id: string;
  name: string;
  icon: string;
  color: string;
  topics: string[];
  count: number;
}

export interface PortalCatalog {
  mode: 'google-drive' | 'mock';
  syncedAt: string;
  subjects: SubjectSummary[];
  lessons: LessonItem[];
  error?: string;
}
