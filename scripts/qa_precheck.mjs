#!/usr/bin/env node
/**
 * Zero-token QA Pre-Check script for TU PORTAL.
 * Supports:
 *   --dir <localPath>   Scan local folder (default: /Users/c/Downloads/TU PORTAL)
 *   --drive             Scan Google Drive root folder directly using .env.local
 *   --limit <n>         Max files per batch (default: 10)
 *   --out <file>        Output JSON path
 *   --force             Re-inspect even if hash/checksum matches
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { google } from 'googleapis';
import { PDFDocument } from 'pdf-lib';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

function parseArgs(argv) {
  const args = {
    dir: '/Users/c/Downloads/TU PORTAL',
    drive: false,
    limit: 10,
    out: null,
    force: false,
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) args.dir = argv[++i];
    else if (argv[i] === '--drive') args.drive = true;
    else if (argv[i] === '--limit' && argv[i + 1]) args.limit = Number(argv[++i]) || 10;
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--force') args.force = true;
  }
  return args;
}

async function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  try {
    const content = await fs.readFile(envPath, 'utf8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env.local optional if env vars are already set
  }
}

function getDriveClient() {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  let email = process.env.GOOGLE_CLIENT_EMAIL;
  let key = process.env.GOOGLE_PRIVATE_KEY;

  if (rawJson) {
    const parsed = JSON.parse(rawJson);
    email = parsed.client_email;
    key = parsed.private_key;
  }
  if (!email || !key) {
    throw new Error('Missing Google Service Account credentials in .env.local');
  }

  const auth = new google.auth.JWT({
    email,
    key: String(key).replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/drive'],
  });
  return google.drive({ version: 'v3', auth });
}

function extractCompactHtml(html) {
  let cleaned = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' [SVG] ')
    .replace(/data:image\/[^"'\s)]+/gi, '[IMG_DATA]');

  const scripts = [];
  cleaned = cleaned.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, code) => {
    const trimmed = code.trim();
    if (trimmed.length > 20) scripts.push(trimmed);
    return '\n';
  });

  const visibleText = cleaned
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

  const scriptText = scripts.join('\n---\n').replace(/\s+/g, ' ').trim();

  return {
    visibleText: visibleText.slice(0, 12000),
    scriptData: scriptText.slice(0, 12000),
    visibleChars: visibleText.length,
    scriptChars: scriptText.length,
  };
}

async function runPlaywrightCheck(filePath) {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    return { available: false, total: 0, passed: 0, failed: 0, note: 'Playwright not installed' };
  }

  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true });
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`file://${filePath}`, { waitUntil: 'domcontentloaded', timeout: 10000 });
    const buttonCount = await page.locator('button').count();
    const inputCount = await page.locator('input').count();

    let clicked = 0;
    const buttons = page.locator('button:visible');
    const maxClicks = Math.min(await buttons.count(), 5);
    for (let i = 0; i < maxClicks; i++) {
      try {
        await buttons.nth(i).click({ timeout: 1000 });
        clicked++;
      } catch {
        // Ignore disabled/hidden buttons
      }
    }

    const total = 2 + (maxClicks > 0 ? 1 : 0);
    const failed = pageErrors.length > 0 ? 1 : 0;
    const passed = total - failed;

    return {
      available: true,
      total,
      passed,
      failed,
      buttonCount,
      inputCount,
      clicked,
      pageErrors,
    };
  } catch (err) {
    return {
      available: true,
      total: 1,
      passed: 0,
      failed: 1,
      pageErrors: [err instanceof Error ? err.message : String(err)],
    };
  } finally {
    await browser?.close();
  }
}

async function walkLocalFiles(dir, rootDir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkLocalFiles(fullPath, rootDir)));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === '.html' || ext === '.htm' || ext === '.pdf') {
        results.push({
          fullPath,
          relativePath: path.relative(rootDir, fullPath),
          fileName: entry.name,
          ext: ext === '.pdf' ? 'pdf' : 'html',
        });
      }
    }
  }
  return results;
}

async function listDriveFolder(drive, folderId) {
  const files = [];
  let pageToken;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, size, modifiedTime, md5Checksum)',
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    if (res.data.files) files.push(...res.data.files);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return files;
}

async function walkDriveFiles(drive, folderId, prefix = '') {
  const children = await listDriveFolder(drive, folderId);
  const results = [];
  for (const item of children) {
    if (!item.id || !item.name) continue;
    if (item.mimeType === FOLDER_MIME) {
      const subPrefix = prefix ? `${prefix}/${item.name}` : item.name;
      results.push(...(await walkDriveFiles(drive, item.id, subPrefix)));
    } else {
      const lower = item.name.toLowerCase();
      if (lower.endsWith('.pdf') || lower.endsWith('.html') || lower.endsWith('.htm')) {
        results.push({
          id: item.id,
          relativePath: prefix ? `${prefix}/${item.name}` : item.name,
          fileName: item.name,
          ext: lower.endsWith('.pdf') ? 'pdf' : 'html',
          sizeBytes: item.size ? Number(item.size) : 0,
          modifiedTime: item.modifiedTime,
          md5Checksum: item.md5Checksum,
        });
      }
    }
  }
  return results;
}

async function runDriveMode(args) {
  await loadEnvLocal();
  const rootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  if (!rootId) throw new Error('Missing GOOGLE_DRIVE_ROOT_FOLDER_ID in .env.local');

  const drive = getDriveClient();
  const rootChildren = await listDriveFolder(drive, rootId);
  const reportFile = rootChildren.find((f) => f.name?.toLowerCase() === 'quality-reports.json');

  let existingReports = {};
  if (reportFile?.id) {
    try {
      const res = await drive.files.get(
        { fileId: reportFile.id, alt: 'media', supportsAllDrives: true },
        { responseType: 'text' }
      );
      const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      const parsed = JSON.parse(raw);
      existingReports = parsed?.reports ?? parsed ?? {};
      await fs.writeFile('/tmp/tu_qa_existing_reports.json', JSON.stringify(parsed, null, 2), 'utf8');
    } catch {
      existingReports = {};
    }
  }

  const allFiles = await walkDriveFiles(drive, rootId);
  const queue = [];

  for (const f of allFiles) {
    const existing =
      existingReports[f.id] ?? existingReports[f.relativePath] ?? existingReports[f.fileName];
    if (!args.force && existing && existing.contentHash && existing.contentHash === f.md5Checksum) {
      continue;
    }
    queue.push(f);
  }

  queue.sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));
  const batch = queue.slice(0, args.limit);

  const tmpDir = '/tmp/tu_qa_files';
  await fs.mkdir(tmpDir, { recursive: true });

  const items = [];
  for (const item of batch) {
    const res = await drive.files.get(
      { fileId: item.id, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' }
    );
    const buffer = Buffer.from(res.data);
    const tmpFile = path.join(tmpDir, `${item.id}.${item.ext}`);
    await fs.writeFile(tmpFile, buffer);

    const contentHash =
      item.md5Checksum ?? crypto.createHash('sha256').update(buffer).digest('hex');

    if (item.ext === 'html') {
      const compact = extractCompactHtml(buffer.toString('utf8'));
      const runtimeTests = await runPlaywrightCheck(tmpFile);
      await fs.unlink(tmpFile).catch(() => {});
      items.push({
        key: item.id,
        fileId: item.id,
        relativePath: item.relativePath,
        fileName: item.fileName,
        fileKind: 'html',
        sizeBytes: item.sizeBytes || buffer.byteLength,
        modifiedTime: item.modifiedTime,
        contentHash,
        runtimeTests,
        compact,
      });
    } else {
      let pageCount = 0;
      let validPdf = false;
      try {
        const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        pageCount = doc.getPageCount();
        validPdf = pageCount > 0;
      } catch {
        validPdf = false;
      }
      items.push({
        key: item.id,
        fileId: item.id,
        relativePath: item.relativePath,
        fileName: item.fileName,
        fileKind: 'pdf',
        tempPdfPath: tmpFile,
        sizeBytes: item.sizeBytes || buffer.byteLength,
        modifiedTime: item.modifiedTime,
        contentHash,
        validPdf,
        pageCount,
      });
    }
  }

  return {
    mode: 'google-drive',
    reportFileId: reportFile?.id ?? null,
    scannedAt: new Date().toISOString(),
    totalFilesInPortal: allFiles.length,
    pendingInQueue: queue.length,
    batchCount: items.length,
    remainingAfterBatch: Math.max(0, queue.length - items.length),
    items,
  };
}

async function runLocalMode(args) {
  const reportPath = path.join(args.dir, 'quality-reports.json');
  let existingReports = {};
  try {
    const raw = await fs.readFile(reportPath, 'utf8');
    const parsed = JSON.parse(raw);
    existingReports = parsed?.reports ?? {};
  } catch {
    existingReports = {};
  }

  const allFiles = await walkLocalFiles(args.dir, args.dir);
  const queue = [];

  for (const file of allFiles) {
    const stat = await fs.stat(file.fullPath);
    const buffer = await fs.readFile(file.fullPath);
    const contentHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const modifiedTime = stat.mtime.toISOString();

    const existing = existingReports[file.relativePath] ?? existingReports[file.fileName];
    if (!args.force && existing && existing.contentHash === contentHash) {
      continue;
    }

    queue.push({ ...file, sizeBytes: stat.size, modifiedTime, contentHash, buffer });
  }

  queue.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  const batch = queue.slice(0, args.limit);

  const items = [];
  for (const item of batch) {
    if (item.ext === 'html') {
      const compact = extractCompactHtml(item.buffer.toString('utf8'));
      const runtimeTests = await runPlaywrightCheck(item.fullPath);
      items.push({
        key: item.relativePath,
        fileName: item.fileName,
        fileKind: 'html',
        sizeBytes: item.sizeBytes,
        modifiedTime: item.modifiedTime,
        contentHash: item.contentHash,
        runtimeTests,
        compact,
      });
    } else {
      let pageCount = 0;
      let validPdf = false;
      try {
        const doc = await PDFDocument.load(item.buffer, { ignoreEncryption: true });
        pageCount = doc.getPageCount();
        validPdf = pageCount > 0;
      } catch {
        validPdf = false;
      }
      items.push({
        key: item.relativePath,
        fileName: item.fileName,
        fileKind: 'pdf',
        fullPath: item.fullPath,
        sizeBytes: item.sizeBytes,
        modifiedTime: item.modifiedTime,
        contentHash: item.contentHash,
        validPdf,
        pageCount,
      });
    }
  }

  return {
    mode: 'local',
    scannedAt: new Date().toISOString(),
    rootDir: args.dir,
    totalFilesInPortal: allFiles.length,
    pendingInQueue: queue.length,
    batchCount: items.length,
    remainingAfterBatch: Math.max(0, queue.length - items.length),
    items,
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const output = args.drive ? await runDriveMode(args) : await runLocalMode(args);
  const jsonStr = JSON.stringify(output, null, 2);
  if (args.out) {
    await fs.writeFile(args.out, jsonStr, 'utf8');
    console.log(
      `Wrote pre-check batch (${output.batchCount}/${output.pendingInQueue} pending, mode=${output.mode}) to ${args.out}`
    );
  } else {
    console.log(jsonStr);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
