export type FileKind = 'pdf' | 'html';

export interface LessonItem {
  id: string;
  title: string;
  fileName: string;
  fileKind: FileKind;
  subjectId: string;
  subjectName: string;
  topicName: string;
  docType: string;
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
  docTypes: string[];
  lessons: LessonItem[];
  error?: string;
}
