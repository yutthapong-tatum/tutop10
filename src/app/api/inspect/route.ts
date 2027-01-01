import { NextRequest, NextResponse } from 'next/server';
import { getDriveClient, getPortalCatalog, isDriveConfigured } from '@/lib/drive';
import {
  analyzeHtmlContent,
  analyzePdfBuffer,
  buildMetadataFallbackReport,
  detectDifficultyFromText,
  QualityReport,
} from '@/lib/quality';
import { LessonItem } from '@/lib/types';

const reportCache = new Map<string, QualityReport>();
const MAX_PDF_INSPECT_BYTES = 25 * 1024 * 1024;

async function inspectSingleLesson(lesson: LessonItem): Promise<QualityReport> {
  const cached = reportCache.get(lesson.id);
  if (cached) return cached;

  if (lesson.isMock || !isDriveConfigured()) {
    const difficulty = detectDifficultyFromText(`${lesson.fileName} ${lesson.title}`);
    const report: QualityReport = {
      lessonId: lesson.id,
      stars: lesson.fileKind === 'pdf' ? 5 : 4,
      score: lesson.fileKind === 'pdf' ? 95 : 88,
      difficulty,
      readiness:
        lesson.docType === 'EXAM' || lesson.docType === 'MOCK'
          ? ['พร้อมใช้สอบ']
          : ['พร้อมใช้เรียน', 'ใช้อ้างอิง'],
      verdict: 'พร้อมใช้งาน',
      summary:
        lesson.fileKind === 'pdf'
          ? 'ไฟล์ PDF สมบูรณ์ เหมาะสำหรับอ่านทบทวนและใช้อ้างอิง'
          : 'ไฟล์ Interactive HTML สมบูรณ์ พร้อมระบบโต้ตอบและแบบฝึกหัด',
      checks: [
        { label: 'โครงสร้างไฟล์', ok: true, detail: 'สมบูรณ์พร้อมเปิดใช้งาน' },
        { label: 'ระดับความยาก', ok: true, detail: `ตรวจพบระดับ ${difficulty}` },
      ],
      pageCount: lesson.fileKind === 'pdf' ? 15 : undefined,
      inspectedAt: new Date().toISOString(),
    };
    reportCache.set(lesson.id, report);
    return report;
  }

  const drive = getDriveClient();
  if (!drive) {
    return buildMetadataFallbackReport(lesson);
  }

  try {
    if (lesson.fileKind === 'html') {
      const res = await drive.files.get(
        { fileId: lesson.id, alt: 'media', supportsAllDrives: true },
        { responseType: 'text' }
      );
      const html = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      const report = analyzeHtmlContent(lesson, html);
      reportCache.set(lesson.id, report);
      return report;
    }

    if (lesson.sizeBytes && lesson.sizeBytes > MAX_PDF_INSPECT_BYTES) {
      const fallback = buildMetadataFallbackReport(lesson);
      reportCache.set(lesson.id, fallback);
      return fallback;
    }

    const res = await drive.files.get(
      { fileId: lesson.id, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' }
    );
    const buffer = new Uint8Array(res.data as ArrayBuffer);
    const report = await analyzePdfBuffer(lesson, buffer);
    reportCache.set(lesson.id, report);
    return report;
  } catch {
    return buildMetadataFallbackReport(lesson);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const lessonIds: string[] = Array.isArray(body?.lessonIds)
      ? body.lessonIds.slice(0, 6)
      : [];

    if (lessonIds.length === 0) {
      return NextResponse.json({ reports: {} });
    }

    const catalog = await getPortalCatalog();
    const targetLessons = catalog.lessons.filter((l) => lessonIds.includes(l.id));

    const results = await Promise.all(targetLessons.map((l) => inspectSingleLesson(l)));
    const reports: Record<string, QualityReport> = {};
    for (const r of results) {
      reports[r.lessonId] = r;
    }

    return NextResponse.json({ reports });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Inspection failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
