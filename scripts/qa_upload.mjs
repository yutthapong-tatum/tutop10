#!/usr/bin/env node
/**
 * Validates and uploads quality-reports.json to Google Drive root folder.
 * Usage: node scripts/qa_upload.mjs --in /tmp/tu_qa_reports.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { google } from 'googleapis';

function parseArgs(argv) {
  const args = { inFile: '/tmp/tu_qa_reports.json' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--in' && argv[i + 1]) args.inFile = argv[++i];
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
    // Ignore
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

async function main() {
  const args = parseArgs(process.argv);
  await loadEnvLocal();

  const rootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  if (!rootId) throw new Error('Missing GOOGLE_DRIVE_ROOT_FOLDER_ID in .env.local');

  const raw = await fs.readFile(args.inFile, 'utf8');
  const parsed = JSON.parse(raw); // Validates JSON syntax
  if (!parsed || typeof parsed.reports !== 'object') {
    throw new Error('Invalid schema: missing top-level "reports" object');
  }

  const drive = getDriveClient();
  const res = await drive.files.list({
    q: `'${rootId}' in parents and name = 'quality-reports.json' and trashed = false`,
    fields: 'files(id, name)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });

  const existing = res.data.files?.[0];
  if (!existing?.id) {
    throw new Error(
      'quality-reports.json not found in Google Drive root folder. Please create an empty quality-reports.json ({}) in your Drive root folder once and grant Editor permission to the Service Account.'
    );
  }

  const formatted = JSON.stringify(parsed, null, 2);
  await drive.files.update({
    fileId: existing.id,
    media: {
      mimeType: 'application/json',
      body: Readable.from([formatted]),
    },
    supportsAllDrives: true,
  });

  console.log(`Updated quality-reports.json on Google Drive (fileId=${existing.id}, reports=${Object.keys(parsed.reports).length})`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
