import { google, drive_v3 } from 'googleapis';
import { buildSubjectSummaries, getMockCatalog } from './mock-data';
import { DocType, LessonItem, PortalCatalog } from './types';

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

function matchDocTypeFolder(folderName: string): DocType | null {
  const normalized = folderName.trim();
  if (normalized === 'สรุป') return 'สรุป';
  if (normalized === 'แบบฝึกหัด') return 'แบบฝึกหัด';
  if (normalized === 'ข้อสอบ') return 'ข้อสอบ';
  return null;
}

function stripPdfExtension(name: string): string {
  return name.replace(/\.pdf$/i, '').trim();
}

async function listFolderChildren(
  drive: drive_v3.Drive,
  folderId: string
): Promise<drive_v3.Schema$File[]> {
  const files: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false and (mimeType = '${FOLDER_MIME}' or mimeType = '${PDF_MIME}')`,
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

    const lessons: LessonItem[] = [];

    await Promise.all(
      subjectFolders.map(async (subjectFolder) => {
        const subjectId = subjectFolder.id!;
        const subjectName = subjectFolder.name!;
        const subjectChildren = await listFolderChildren(drive, subjectId);

        // PDFs directly under Subject folder
        for (const item of subjectChildren) {
          if (item.mimeType === PDF_MIME && item.id && item.name) {
            lessons.push({
              id: item.id,
              title: stripPdfExtension(item.name),
              fileName: item.name,
              subjectId,
              subjectName,
              topicName: 'ทั่วไป',
              docType: 'อื่นๆ',
              sizeBytes: item.size ? Number(item.size) : undefined,
              modifiedTime: item.modifiedTime ?? undefined,
            });
          }
        }

        // Subfolders under Subject: either DocType folder or Topic folder
        const level2Folders = subjectChildren.filter((f) => f.mimeType === FOLDER_MIME && f.id && f.name);
        await Promise.all(
          level2Folders.map(async (l2Folder) => {
            const directDocType = matchDocTypeFolder(l2Folder.name!);
            const l2Children = await listFolderChildren(drive, l2Folder.id!);

            if (directDocType) {
              for (const pdf of l2Children) {
                if (pdf.mimeType === PDF_MIME && pdf.id && pdf.name) {
                  lessons.push({
                    id: pdf.id,
                    title: stripPdfExtension(pdf.name),
                    fileName: pdf.name,
                    subjectId,
                    subjectName,
                    topicName: 'ทั่วไป',
                    docType: directDocType,
                    sizeBytes: pdf.size ? Number(pdf.size) : undefined,
                    modifiedTime: pdf.modifiedTime ?? undefined,
                  });
                }
              }
              return;
            }

            // Level 2 is a Topic folder
            const topicName = l2Folder.name!;
            for (const item of l2Children) {
              if (item.mimeType === PDF_MIME && item.id && item.name) {
                lessons.push({
                  id: item.id,
                  title: stripPdfExtension(item.name),
                  fileName: item.name,
                  subjectId,
                  subjectName,
                  topicName,
                  docType: 'อื่นๆ',
                  sizeBytes: item.size ? Number(item.size) : undefined,
                  modifiedTime: item.modifiedTime ?? undefined,
                });
              }
            }

            // Level 3 under Topic: DocType folders (สรุป / แบบฝึกหัด / ข้อสอบ)
            const level3Folders = l2Children.filter((f) => f.mimeType === FOLDER_MIME && f.id && f.name);
            await Promise.all(
              level3Folders.map(async (l3Folder) => {
                const docType = matchDocTypeFolder(l3Folder.name!) ?? 'อื่นๆ';
                const l3Children = await listFolderChildren(drive, l3Folder.id!);
                for (const pdf of l3Children) {
                  if (pdf.mimeType === PDF_MIME && pdf.id && pdf.name) {
                    lessons.push({
                      id: pdf.id,
                      title: stripPdfExtension(pdf.name),
                      fileName: pdf.name,
                      subjectId,
                      subjectName,
                      topicName,
                      docType,
                      sizeBytes: pdf.size ? Number(pdf.size) : undefined,
                      modifiedTime: pdf.modifiedTime ?? undefined,
                    });
                  }
                }
              })
            );
          })
        );
      })
    );

    lessons.sort((a, b) => {
      const s = a.subjectName.localeCompare(b.subjectName, 'th');
      if (s !== 0) return s;
      const t = a.topicName.localeCompare(b.topicName, 'th');
      if (t !== 0) return t;
      return a.title.localeCompare(b.title, 'th');
    });

    const catalog: PortalCatalog = {
      mode: 'google-drive',
      syncedAt: new Date().toISOString(),
      subjects: buildSubjectSummaries(lessons),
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
