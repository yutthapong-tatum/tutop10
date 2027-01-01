import { google, drive_v3 } from 'googleapis';
import { buildDocTypes, buildSubjectSummaries, getMockCatalog } from './mock-data';
import { normalizeDifficulty, QualityReport } from './quality';
import { FileKind, LessonItem, PortalCatalog } from './types';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PDF_MIME = 'application/pdf';
const CACHE_TTL_MS = 60 * 1000;

let cachedCatalog: { data: PortalCatalog; expiresAt: number } | null = null;

function parseServiceAccount(): { client_email: string; private_key: string } | null {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.client_email && parsed.private_key) {
        return {
          client_email: parsed.client_email,
          private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Fallback to individual env vars
    }
  }

  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  if (clientEmail && privateKey) {
    return {
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function isDriveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID && parseServiceAccount());
}

export function getDriveClient(): drive_v3.Drive | null {
  const creds = parseServiceAccount();
  if (!creds) return null;

  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });

  return google.drive({ version: 'v3', auth });
}

function detectFileKind(file: drive_v3.Schema$File): FileKind | null {
  const name = (file.name ?? '').toLowerCase();
  const mime = (file.mimeType ?? '').toLowerCase();
  if (mime === PDF_MIME || name.endsWith('.pdf')) return 'pdf';
  if (mime === 'text/html' || mime === 'application/xhtml+xml' || name.endsWith('.html') || name.endsWith('.htm')) {
    return 'html';
  }
  return null;
}

function stripExtension(name: string): string {
  return name.replace(/\.(pdf|html?)$/i, '').trim();
}

function detectDocTypeFromFileName(fileName: string, kind: FileKind): string {
  const lower = fileName.toLowerCase();

  if (/(?:^|[\W_])mock\d*/i.test(lower)) {
    return 'MOCK';
  }
  if (/(?:^|[\W_])(quiz|exam|test)|ข้อสอบ|แนวข้อสอบ/i.test(lower)) {
    return 'EXAM';
  }
  if (/(?:^|[\W_])flash(card)?s?|แฟลชการ์ด/i.test(lower)) {
    return 'FLASH';
  }
  if (/slidesite|studysite|(?:^|[\W_])site(?:$|[\W_])/i.test(lower)) {
    return 'STUDY_SITE';
  }
  if (/(?:^|[\W_])(deck|slide|summary)(?:$|[\W_])|สรุป/i.test(lower) || kind === 'pdf') {
    return 'STUDY_DECK';
  }
  if (kind === 'html') {
    return 'STUDY_SITE';
  }
  return 'GENERAL';
}

async function listFolderChildren(
  drive: drive_v3.Drive,
  folderId: string
): Promise<drive_v3.Schema$File[]> {
  const files: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, size, modifiedTime)',
      orderBy: 'folder, name',
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    if (res.data.files) {
      files.push(...res.data.files);
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return files;
}

async function loadDriveQualityReports(
  drive: drive_v3.Drive,
  rootChildren: drive_v3.Schema$File[]
): Promise<Record<string, Omit<QualityReport, 'lessonId'>>> {
  const reportFile = rootChildren.find(
    (f) => f.name?.toLowerCase() === 'quality-reports.json' && f.id
  );
  if (!reportFile?.id) return {};

  try {
    const res = await drive.files.get(
      { fileId: reportFile.id, alt: 'media', supportsAllDrives: true },
      { responseType: 'text' }
    );
    const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    const parsed = JSON.parse(raw);
    const reports = parsed?.reports ?? parsed;
    if (reports && typeof reports === 'object') {
      const normalized: Record<string, Omit<QualityReport, 'lessonId'>> = {};
      for (const [key, val] of Object.entries(reports)) {
        if (val && typeof val === 'object') {
          const item = val as Omit<QualityReport, 'lessonId'>;
          normalized[key] = {
            ...item,
            difficulty: normalizeDifficulty(item.difficulty),
          };
        }
      }
      return normalized;
    }
  } catch {
    // Ignore malformed quality-reports.json
  }
  return {};
}

export async function getPortalCatalog(forceRefresh = false): Promise<PortalCatalog> {
  if (!isDriveConfigured()) {
    return getMockCatalog();
  }

  const now = Date.now();
  if (!forceRefresh && cachedCatalog && cachedCatalog.expiresAt > now) {
    return cachedCatalog.data;
  }

  const rootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID!;
  const drive = getDriveClient();
  if (!drive) {
    return getMockCatalog();
  }

  try {
    const rootChildren = await listFolderChildren(drive, rootId);
    const subjectFolders = rootChildren.filter((f) => f.mimeType === FOLDER_MIME && f.id && f.name);
    const driveQualityMap = await loadDriveQualityReports(drive, rootChildren);

    const lessons: LessonItem[] = [];

    await Promise.all(
      subjectFolders.map(async (subjectFolder) => {
        const subjectId = subjectFolder.id!;
        const subjectName = subjectFolder.name!;
        const subjectChildren = await listFolderChildren(drive, subjectId);

        // Files directly under Subject folder (auto-classify docType/topicName from filename)
        for (const item of subjectChildren) {
          const kind = detectFileKind(item);
          if (kind && item.id && item.name) {
            const inferredType = detectDocTypeFromFileName(item.name, kind);
            lessons.push({
              id: item.id,
              title: stripExtension(item.name),
              fileName: item.name,
              fileKind: kind,
              subjectId,
              subjectName,
              topicName: inferredType,
              docType: inferredType,
              sizeBytes: item.size ? Number(item.size) : undefined,
              modifiedTime: item.modifiedTime ?? undefined,
            });
          }
        }

        // Level 2 folders under Subject (e.g. EXAM, FLASH, MOCK, STUDY_DECK, STUDY_SITE)
        const categoryFolders = subjectChildren.filter((f) => f.mimeType === FOLDER_MIME && f.id && f.name);
        await Promise.all(
          categoryFolders.map(async (catFolder) => {
            const docType = catFolder.name!.trim();
            const catChildren = await listFolderChildren(drive, catFolder.id!);

            for (const item of catChildren) {
              const kind = detectFileKind(item);
              if (kind && item.id && item.name) {
                lessons.push({
                  id: item.id,
                  title: stripExtension(item.name),
                  fileName: item.name,
                  fileKind: kind,
                  subjectId,
                  subjectName,
                  topicName: docType,
                  docType,
                  sizeBytes: item.size ? Number(item.size) : undefined,
                  modifiedTime: item.modifiedTime ?? undefined,
                });
              }
            }

            // Optional Level 3 subfolders inside Category (e.g. PHYSIC/EXAM/บทที่1/quiz.html)
            const level3Folders = catChildren.filter((f) => f.mimeType === FOLDER_MIME && f.id && f.name);
            await Promise.all(
              level3Folders.map(async (l3Folder) => {
                const subTopic = l3Folder.name!.trim();
                const l3Children = await listFolderChildren(drive, l3Folder.id!);
                for (const item of l3Children) {
                  const kind = detectFileKind(item);
                  if (kind && item.id && item.name) {
                    lessons.push({
                      id: item.id,
                      title: stripExtension(item.name),
                      fileName: item.name,
                      fileKind: kind,
                      subjectId,
                      subjectName,
                      topicName: `${docType} / ${subTopic}`,
                      docType,
                      sizeBytes: item.size ? Number(item.size) : undefined,
                      modifiedTime: item.modifiedTime ?? undefined,
                    });
                  }
                }
              })
            );
          })
        );
      })
    );

    for (const lesson of lessons) {
      const relKey = `${lesson.subjectName}/${lesson.topicName}/${lesson.fileName}`;
      const matched =
        driveQualityMap[lesson.id] ??
        driveQualityMap[relKey] ??
        driveQualityMap[lesson.fileName];
      if (matched) {
        lesson.quality = {
          ...matched,
          lessonId: lesson.id,
          source: 'ai',
        };
      }
    }

    lessons.sort((a, b) => {
      const s = a.subjectName.localeCompare(b.subjectName, 'th');
      if (s !== 0) return s;
      const t = a.docType.localeCompare(b.docType, 'th');
      if (t !== 0) return t;
      return a.title.localeCompare(b.title, 'th');
    });

    const catalog: PortalCatalog = {
      mode: 'google-drive',
      syncedAt: new Date().toISOString(),
      subjects: buildSubjectSummaries(lessons),
      docTypes: buildDocTypes(lessons),
      lessons,
    };

    cachedCatalog = { data: catalog, expiresAt: now + CACHE_TTL_MS };
    return catalog;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to sync Google Drive';
    return {
      ...getMockCatalog(),
      error: message,
    };
  }
}
