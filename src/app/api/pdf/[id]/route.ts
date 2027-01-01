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
      heading: 'Page 1 - Lesson Overview (Demo Mode)',
      lines: [
        `Document: ${lesson.fileName}`,
        `Lesson ID: ${lesson.id}`,
        `Pages: 3 (Generated locally for testing PDF.js Reader)`,
        '',
        'Key Objectives:',
        '1. Read and review core concepts directly in your browser.',
        '2. No file download required - works smoothly on desktop, iPad, and mobile.',
        '3. Connect your Google Drive folder in .env.local to load your real PDFs.',
      ],
    },
    {
      heading: 'Page 2 - Core Formulas & Concepts',
      lines: [
        'Summary Notes:',
        '- Concept A: Understand the foundational definitions and relationships.',
        '- Concept B: Apply step-by-step problem solving techniques.',
        '- Concept C: Review common mistakes and exam traps.',
        '',
        'Practice Tip:',
        'Mark this lesson as Done once you finish reviewing all 3 pages.',
      ],
    },
    {
      heading: 'Page 3 - Quick Self-Check',
      lines: [
        'Self-Check Questions:',
        'Q1. Can you explain the main theorem in your own words?',
        'Q2. Which formula applies when boundary conditions change?',
        'Q3. Try solving the practice set without looking at Page 2.',
        '',
        'End of Demo Document.',
      ],
    },
  ];

  for (const p of pages) {
    const page = pdfDoc.addPage([595.28, 841.89]); // A4
    const { height } = page.getSize();

    page.drawRectangle({
      x: 42,
      y: height - 90,
      width: 511,
      height: 46,
      color: rgb(0.94, 0.96, 1),
    });

    page.drawText('STUDY PORTAL - WEB PDF VIEWER', {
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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (id.startsWith('mock-') || !isDriveConfigured()) {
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
    const rangeHeader = request.headers.get('range');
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
    headers.set('Content-Type', 'application/pdf');
    headers.set('Content-Disposition', 'inline');
    headers.set('Cache-Control', 'private, max-age=1800');
    headers.set('X-Content-Type-Options', 'nosniff');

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
    const message = err instanceof Error ? err.message : 'Unable to stream PDF';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
