import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'node:stream';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDriveClient, isDriveConfigured } from '@/lib/drive';
import { MOCK_LESSONS } from '@/lib/mock-data';

async function buildMockPdfBytes(id: string): Promise<Uint8Array> {
  const lesson = MOCK_LESSONS.find((l) => l.id === id) ?? MOCK_LESSONS[0];
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pages = [
    {
      heading: 'Page 1 - TU PORTAL (Demo PDF)',
      lines: [
        `Subject: ${lesson.subjectName} | Category: ${lesson.docType}`,
        `Lesson ID: ${lesson.id}`,
        '',
        'This is a real multi-page PDF streamed inline to PDF.js.',
        'Connect your Google Drive TU PORTAL folder in Vercel to load your real PDFs.',
      ],
    },
    {
      heading: 'Page 2 - Study Notes',
      lines: [
        '- Key Concept 1: Conservation of Mechanical Energy (E1 = E2).',
        '- Key Concept 2: Kinetic Energy + Potential Energy.',
        '- Mark this lesson as Done when finished.',
      ],
    },
  ];

  for (const p of pages) {
    const page = pdfDoc.addPage([595.28, 841.89]);
    const { height } = page.getSize();
    page.drawRectangle({
      x: 42,
      y: height - 90,
      width: 511,
      height: 46,
      color: rgb(0.94, 0.96, 1),
    });
    page.drawText('TU PORTAL - WEB PDF VIEWER', {
      x: 54,
      y: height - 63,
      size: 11,
      font: fontBold,
      color: rgb(0.15, 0.39, 0.92),
    });
    page.drawText(p.heading, {
      x: 42,
      y: height - 130,
      size: 16,
      font: fontBold,
      color: rgb(0.1, 0.12, 0.18),
    });
    let y = height - 168;
    for (const line of p.lines) {
      if (line) {
        page.drawText(line, {
          x: 42,
          y,
          size: 11.5,
          font: fontRegular,
          color: rgb(0.22, 0.25, 0.32),
        });
      }
      y -= 24;
    }
  }

  return pdfDoc.save();
}

function buildMockHtml(id: string): string {
  const lesson = MOCK_LESSONS.find((l) => l.id === id) ?? MOCK_LESSONS[1];
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${lesson.title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .card { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #ede9fe; color: #6d28d9; font-size: 12px; font-weight: 600; }
    h1 { font-size: 20px; margin: 12px 0 8px; }
    p { font-size: 14px; color: #475569; line-height: 1.6; }
    .q { margin-top: 20px; padding: 16px; background: #f1f5f9; border-radius: 12px; }
    button { margin-top: 10px; margin-right: 8px; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; font-size: 13px; }
    button:hover { background: #e0e7ff; border-color: #6366f1; }
    #ans { margin-top: 12px; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">${lesson.subjectName} • ${lesson.docType} (Interactive HTML Demo)</span>
    <h1>${lesson.title}</h1>
    <p>ไฟล์ HTML Interactive (Quiz / Flashcard / SlideSite / Mock) จาก Google Drive จะเปิดรันบนหน้าเว็บแบบนี้เลยโดยไม่ต้องดาวน์โหลดลงเครื่อง</p>
    <div class="q">
      <div><strong>ตัวอย่างคำถาม:</strong> กฎอนุรักษ์พลังงานกลกล่าวว่าอย่างไรเมื่อไม่มีแรงภายนอกมากระทำ?</div>
      <button onclick="document.getElementById('ans').textContent='✓ ถูกต้อง! พลังงานกลรวม (Ek + Ep) มีค่าคงที่'">E1 = E2 (คงที่)</button>
      <button onclick="document.getElementById('ans').textContent='✗ ลองใหม่อีกครั้งนะครับ'">พลังงานหายไปเสมอ</button>
      <div id="ans"></div>
    </div>
  </div>
</body>
</html>`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const kindParam = request.nextUrl.searchParams.get('kind');

  if (id.startsWith('mock-') || !isDriveConfigured()) {
    const mockLesson = MOCK_LESSONS.find((l) => l.id === id);
    const isHtml = kindParam === 'html' || mockLesson?.fileKind === 'html';

    if (isHtml) {
      const html = buildMockHtml(id);
      return new NextResponse(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': 'inline',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    const bytes = await buildMockPdfBytes(id);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const drive = getDriveClient();
  if (!drive) {
    return NextResponse.json({ error: 'Google Drive client not configured' }, { status: 500 });
  }

  try {
    const isHtml = kindParam === 'html';
    const rangeHeader = isHtml ? null : request.headers.get('range');

    const res = await drive.files.get(
      { fileId: id, alt: 'media', supportsAllDrives: true },
      {
        responseType: 'stream',
        headers: rangeHeader ? { Range: rangeHeader } : undefined,
      }
    );

    const nodeStream = res.data as unknown as Readable;
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

    const headers = new Headers();
    headers.set(
      'Content-Type',
      isHtml ? 'text/html; charset=utf-8' : 'application/pdf'
    );
    headers.set('Content-Disposition', 'inline');
    headers.set('Cache-Control', 'private, max-age=1800');
    if (!isHtml) {
      headers.set('X-Content-Type-Options', 'nosniff');
    }

    const contentLength = res.headers['content-length'];
    if (contentLength) headers.set('Content-Length', String(contentLength));

    const contentRange = res.headers['content-range'];
    if (contentRange) headers.set('Content-Range', String(contentRange));

    const acceptRanges = res.headers['accept-ranges'];
    if (acceptRanges) headers.set('Accept-Ranges', String(acceptRanges));

    return new NextResponse(webStream, {
      status: res.status === 206 ? 206 : 200,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to stream file';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
