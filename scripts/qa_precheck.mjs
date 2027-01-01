#!/usr/bin/env node
/**
 * Zero-token QA Pre-Check script for TU PORTAL.
 * - Scans .html and .pdf files, computes sha256 + modifiedTime
 * - Skips files already verified with the same contentHash in quality-reports.json
 * - Extracts compact text from .html (stripping CSS/SVG bloat)
 * - Checks PDF integrity and page count via pdf-lib
 * - Runs headless Playwright runtime check if playwright is installed
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

function parseArgs(argv) {
  const args = {
    dir: '/Users/c/Downloads/TU PORTAL',
    limit: 12,
    out: null,
    force: false,
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) args.dir = argv[++i];
    else if (argv[i] === '--limit' && argv[i + 1]) args.limit = Number(argv[++i]) || 12;
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--force') args.force = true;
  }
  return args;
}

async function walkFiles(dir, rootDir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath, rootDir)));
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

function extractCompactHtml(html) {
  // Remove CSS styles and large base64/SVG paths to save tokens
  let cleaned = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' [SVG] ')
    .replace(/data:image\/[^"'\s)]+/gi, '[IMG_DATA]');

  // Extract inline script blocks separately (often contain quiz questions & answer keys)
  const scripts = [];
  cleaned = cleaned.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, code) => {
    const trimmed = code.trim();
    if (trimmed.length > 20) {
      scripts.push(trimmed);
    }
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

async function main() {
  const args = parseArgs(process.argv);
  const reportPath = path.join(args.dir, 'quality-reports.json');

  let existingReports = {};
  try {
    const raw = await fs.readFile(reportPath, 'utf8');
    const parsed = JSON.parse(raw);
    existingReports = parsed?.reports ?? {};
  } catch {
    existingReports = {};
  }

  const allFiles = await walkFiles(args.dir, args.dir);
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

    queue.push({
      ...file,
      sizeBytes: stat.size,
      modifiedTime,
      contentHash,
      buffer,
    });
  }

  // Sort newest modified first
  queue.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  const batch = queue.slice(0, args.limit);

  const items = [];
  for (const item of batch) {
    if (item.ext === 'html') {
      const html = item.buffer.toString('utf8');
      const compact = extractCompactHtml(html);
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

  const output = {
    scannedAt: new Date().toISOString(),
    rootDir: args.dir,
    totalFilesInPortal: allFiles.length,
    pendingInQueue: queue.length,
    batchCount: items.length,
    remainingAfterBatch: Math.max(0, queue.length - items.length),
    items,
  };

  const jsonStr = JSON.stringify(output, null, 2);
  if (args.out) {
    await fs.writeFile(args.out, jsonStr, 'utf8');
    console.log(`Wrote pre-check batch (${items.length}/${queue.length} pending) to ${args.out}`);
  } else {
    console.log(jsonStr);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
