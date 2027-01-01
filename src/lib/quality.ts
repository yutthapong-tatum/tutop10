import { PDFDocument } from 'pdf-lib';
import { LessonItem } from './types';

export type DifficultyLevel = 'STD' | 'TU' | 'BOSS';

export function normalizeDifficulty(raw?: string | null): DifficultyLevel {
  if (!raw) return 'STD';
  const trimmed = raw.trim();
  if (trimmed === 'BOSS' || /boss\s*\+/i.test(trimmed)) return 'BOSS';
  if (/^(tu|bench(mark)?|hard|boss)$/i.test(trimmed)) return 'TU';
  if (/^(std|standard)$/i.test(trimmed)) return 'STD';
  return detectDifficultySignal(trimmed) ?? 'STD';
}
export type AuditStatus = 'PASS' | 'CONDITIONAL' | 'FAIL' | 'UNVERIFIED';

export interface QualityIssue {
  location: string;
  severity: 'critical' | 'minor';
  wrongContent: string;
  reason: string;
  fix: string;
  reference?: string;
}

export interface QuestionAuditItem {
  questionNo: number | string;
  independentAnswer: string;
  originalAnswer: string;
  verified: boolean;
  evidence: string;
}

export interface QualityReport {
  lessonId: string;
  fileId?: string;
  modifiedTime?: string;
  contentHash?: string;
  auditStatus?: AuditStatus;
  coverage?: string;
  criticalErrors?: number;
  verificationMethod?: string[];
  runtimeTests?: {
    total: number;
    passed: number;
    failed: number;
  };
  verificationConfidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  stars: number; // 1 to 5
  score: number; // 0 to 100
  difficulty: DifficultyLevel;
  readiness: string[]; // e.g. ['พร้อมใช้เรียน', 'พร้อมใช้สอบ', 'ใช้อ้างอิง']
  verdict: 'พร้อมใช้งาน' | 'พอใช้ได้' | 'ควรตรวจสอบ';
  summary: string;
  questionAudit?: QuestionAuditItem[];
  issues?: QualityIssue[];
  checks: Array<{ label: string; ok: boolean; detail: string }>;
  pageCount?: number;
  inspectedAt: string;
  source?: 'ai' | 'heuristic';
}

function detectDifficultySignal(text: string): DifficultyLevel | null {
  // BOSS signals (uppercase BOSS or legacy Boss+ / competition level)
  if (
    /\(BOSS\)|(?:^|[\W_])BOSS(?:$|[\W_])/.test(text) ||
    /boss\s*\+|ระดับ\s*s\+|s\+|โอลิมปิก|ค่าย\s*1|ค่าย\s*2|ijso|posn|สอวน/i.test(text)
  ) {
    return 'BOSS';
  }

  // TU signals (new TU / general HARD / legacy Benchmark, Bench, or mixed-case Boss without +)
  if (
    /\((?:TU|HARD)\)|(?:^|[\W_])(?:TU|HARD)(?:$|[\W_])|\bbench(?:mark)?\b|\bboss\b|\(boss\s*\)|ยากมาก|เข้มข้น|โค้งสุดท้าย|tu\s*8\d|tu\s*9\d|เตรียมอุดม/i.test(
      text
    )
  ) {
    return 'TU';
  }

  // STD signals
  if (/\bstd\b|\(std\s*\)|standard|พื้นฐาน|เบื้องต้น/i.test(text)) {
    return 'STD';
  }

  return null;
}

export function detectDifficultyFromText(
  primaryText: string,
  fallbackContent?: string
): DifficultyLevel {
  // Prioritize explicit tags in filename/title before inspecting body content
  const primaryMatch = detectDifficultySignal(primaryText);
  if (primaryMatch) return primaryMatch;

  if (fallbackContent) {
    const contentMatch = detectDifficultySignal(fallbackContent);
    if (contentMatch) return contentMatch;
  }

  // Default heuristic by category
  if (/mock|exam|quiz/i.test(primaryText)) return 'TU';
  return 'STD';
}

function defaultReadiness(lesson: LessonItem): string[] {
  const cat = lesson.docType.toUpperCase();
  if (cat === 'EXAM' || cat === 'MOCK') return ['พร้อมใช้สอบ'];
  if (cat === 'FLASH') return ['พร้อมใช้เรียน', 'ทบทวนไว'];
  if (cat === 'STUDY_SITE') return ['พร้อมใช้เรียน', 'ใช้อ้างอิง'];
  if (cat === 'STUDY_DECK') return ['พร้อมใช้เรียน', 'ใช้อ้างอิง'];
  return ['พร้อมใช้เรียน'];
}

export function analyzeHtmlContent(lesson: LessonItem, html: string): QualityReport {
  const checks: Array<{ label: string; ok: boolean; detail: string }> = [];
  let score = 0;

  const trimmed = html.trim();
  const hasHtmlStructure = /<html|<body|<div/i.test(trimmed) && trimmed.length > 500;
  checks.push({
    label: 'โครงสร้างไฟล์ HTML',
    ok: hasHtmlStructure,
    detail: hasHtmlStructure ? 'ไฟล์สมบูรณ์ เปิดแสดงผลได้' : 'โครงสร้างไม่สมบูรณ์หรือไฟล์สั้นเกินไป',
  });
  if (hasHtmlStructure) score += 20;

  // Strip tags to measure actual readable text
  const textOnly = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const textLen = textOnly.length;
  const hasRichText = textLen >= 400;
  checks.push({
    label: 'ปริมาณเนื้อหา',
    ok: hasRichText,
    detail: `พบข้อความ ~${textLen.toLocaleString()} ตัวอักษร`,
  });
  if (textLen >= 1500) score += 25;
  else if (textLen >= 400) score += 15;
  else if (textLen >= 100) score += 8;

  const hasInteractive =
    /<script/i.test(trimmed) &&
    /(<button|<input|onclick|addEventListener|quiz|score|answer)/i.test(trimmed);
  checks.push({
    label: 'ระบบ Interactive / แบบทดสอบ',
    ok: hasInteractive,
    detail: hasInteractive
      ? 'มีสคริปต์โต้ตอบ/ปุ่มกดใช้งานได้จริง'
      : 'เป็นหน้าอ่านเนื้อหาแบบ Static',
  });
  if (hasInteractive) score += 25;
  else if (lesson.docType.toUpperCase() === 'STUDY_SITE') score += 15;

  const hasVisualPolish =
    /<style/i.test(trimmed) || /tailwind|class=/i.test(trimmed) || /<svg|<canvas/i.test(trimmed);
  checks.push({
    label: 'การจัดหน้าและภาพประกอบ',
    ok: hasVisualPolish,
    detail: hasVisualPolish ? 'มี Styling/Layout อ่านง่าย' : 'ไม่มี CSS จัดหน้า',
  });
  if (hasVisualPolish) score += 15;

  const hasBrokenSignals = /lorem ipsum|TODO:|FIXME:|undefined\s*<\/|error loading/i.test(textOnly);
  checks.push({
    label: 'ความเรียบร้อยของข้อความ',
    ok: !hasBrokenSignals,
    detail: !hasBrokenSignals ? 'ไม่พบข้อความค้าง/Placeholder' : 'พบคำว่า TODO หรือ Placeholder',
  });
  if (!hasBrokenSignals) score += 15;

  const clampedScore = Math.min(100, Math.max(20, score));
  const stars = Math.max(1, Math.min(5, Math.round((clampedScore / 100) * 5)));
  const difficulty = detectDifficultyFromText(
    `${lesson.fileName} ${lesson.title}`,
    textOnly.slice(0, 2000)
  );
  const readiness = defaultReadiness(lesson);

  const verdict: QualityReport['verdict'] =
    stars >= 4 ? 'พร้อมใช้งาน' : stars === 3 ? 'พอใช้ได้' : 'ควรตรวจสอบ';

  const summary =
    stars >= 4
      ? `เนื้อหาครบถ้วน (${textLen.toLocaleString()} ตัวอักษร)${hasInteractive ? ' มีระบบโต้ตอบครบ' : ''} เหมาะสำหรับ${readiness.join('และ')}`
      : `เนื้อหาค่อนข้างสั้นหรือขาดบางองค์ประกอบ ควรเปิดเช็คก่อนใช้งาน`;

  return {
    lessonId: lesson.id,
    stars,
    score: clampedScore,
    difficulty,
    readiness,
    verdict,
    summary,
    checks,
    inspectedAt: new Date().toISOString(),
  };
}

export async function analyzePdfBuffer(
  lesson: LessonItem,
  buffer: Uint8Array
): Promise<QualityReport> {
  const checks: Array<{ label: string; ok: boolean; detail: string }> = [];
  let score = 0;
  let pageCount = 0;
  let validPdf = false;

  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    pageCount = doc.getPageCount();
    validPdf = pageCount > 0;
  } catch {
    validPdf = false;
  }

  checks.push({
    label: 'ความสมบูรณ์ของไฟล์ PDF',
    ok: validPdf,
    detail: validPdf ? `เปิดอ่านได้ปกติ (${pageCount} หน้า)` : 'ไฟล์อาจเสียหายหรือเข้ารหัส',
  });
  if (validPdf) score += 40;

  const hasEnoughPages = pageCount >= 2;
  checks.push({
    label: 'ความยาวเนื้อหา',
    ok: hasEnoughPages,
    detail: pageCount >= 10 ? `เนื้อหาจุใจ ${pageCount} หน้า` : `มี ${pageCount} หน้า`,
  });
  if (pageCount >= 5) score += 30;
  else if (pageCount >= 2) score += 20;
  else if (pageCount === 1) score += 12;

  const sizeKb = Math.round(buffer.byteLength / 1024);
  const goodSize = sizeKb >= 30;
  checks.push({
    label: 'ความคมชัด/ขนาดไฟล์',
    ok: goodSize,
    detail: sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB (กราฟิก/เนื้อหาครบ)` : `${sizeKb} KB`,
  });
  if (goodSize) score += 30;
  else score += 10;

  const clampedScore = Math.min(100, Math.max(20, score));
  const stars = Math.max(1, Math.min(5, Math.round((clampedScore / 100) * 5)));
  const difficulty = detectDifficultyFromText(`${lesson.fileName} ${lesson.title}`);
  const readiness = defaultReadiness(lesson);

  const verdict: QualityReport['verdict'] =
    stars >= 4 ? 'พร้อมใช้งาน' : stars === 3 ? 'พอใช้ได้' : 'ควรตรวจสอบ';

  const summary = validPdf
    ? `PDF สมบูรณ์ ${pageCount} หน้า (${sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`}) เหมาะสำหรับ${readiness.join('และ')}`
    : 'ไม่สามารถอ่านโครงสร้าง PDF ได้ ควรตรวจสอบไฟล์ต้นฉบับ';

  return {
    lessonId: lesson.id,
    stars,
    score: clampedScore,
    difficulty,
    readiness,
    verdict,
    summary,
    checks,
    pageCount,
    inspectedAt: new Date().toISOString(),
  };
}

export function buildMetadataFallbackReport(lesson: LessonItem): QualityReport {
  const difficulty = detectDifficultyFromText(`${lesson.fileName} ${lesson.title}`);
  const readiness = defaultReadiness(lesson);
  const sizeKb = lesson.sizeBytes ? Math.round(lesson.sizeBytes / 1024) : 0;
  const stars = sizeKb >= 100 || lesson.isMock ? 4 : 3;

  return {
    lessonId: lesson.id,
    stars,
    score: stars * 20,
    difficulty,
    readiness,
    verdict: stars >= 4 ? 'พร้อมใช้งาน' : 'พอใช้ได้',
    summary: `ประเมินจากข้อมูลไฟล์ (${sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`}) เหมาะสำหรับ${readiness.join('และ')}`,
    checks: [
      {
        label: 'ขนาดไฟล์ใน Drive',
        ok: sizeKb > 10,
        detail: sizeKb > 0 ? `${sizeKb} KB` : 'ไม่ระบุขนาด',
      },
    ],
    inspectedAt: new Date().toISOString(),
  };
}
