import { readFileSync, existsSync, writeFileSync } from 'fs';
import path from 'path';
import { google } from 'googleapis';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive'
];

export const TOKEN_PATH = path.resolve(process.cwd(), 'oauth-token.json');
export const OAUTH_REDIRECT_URI =
  process.env.GOOGLE_OAUTH_REDIRECT_URI || 'http://localhost:8080/oauth/callback';

const BRAND_ORANGE = { red: 0xF2 / 255, green: 0x56 / 255, blue: 0x23 / 255 };
const LIGHT_GRAY = { red: 0.93, green: 0.93, blue: 0.93 };
const WHITE = { red: 1, green: 1, blue: 1 };

let _auth;
let _sheets;
let _drive;

/**
 * Load a Google service account key JSON object from environment.
 *
 * Priority:
 *   1) GOOGLE_SERVICE_ACCOUNT_JSON — base64-encoded JSON (preferred in Cloud Run)
 *   2) GOOGLE_SERVICE_ACCOUNT_JSON — raw JSON string (backward compatible)
 *   3) GOOGLE_APPLICATION_CREDENTIALS — absolute path to a JSON file on disk
 *
 * Returns parsed service account object or null if none configured.
 */
export function loadServiceAccountKey() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
  if (raw) {
    const trimmed = raw.trim();
    // Detect base64: starts without '{' (raw JSON begins with '{')
    if (trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch (err) {
        throw new Error(`GOOGLE_SERVICE_ACCOUNT_JSON 파싱 실패 (raw JSON): ${err.message}`);
      }
    }
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
      return JSON.parse(decoded);
    } catch (err) {
      throw new Error(`GOOGLE_SERVICE_ACCOUNT_JSON 파싱 실패 (base64): ${err.message}`);
    }
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || '';
  if (credPath && existsSync(credPath)) {
    try {
      return JSON.parse(readFileSync(credPath, 'utf8'));
    } catch (err) {
      throw new Error(`GOOGLE_APPLICATION_CREDENTIALS 읽기 실패 (${credPath}): ${err.message}`);
    }
  }

  return null;
}

/**
 * Build a fresh OAuth2 client (unauthenticated).
 * Used both here (to load saved tokens) and by the /oauth router (to drive consent).
 */
export function buildOAuthClient() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      'GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET not set. Google Cloud Console 에서 OAuth 2.0 클라이언트 ID 를 발급받아 .env 에 추가하세요.'
    );
  }
  return new google.auth.OAuth2(clientId, clientSecret, OAUTH_REDIRECT_URI);
}

export function saveTokens(tokens) {
  writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2), 'utf8');
  logger.info(`[sheets] OAuth tokens saved → ${TOKEN_PATH}`);
}

function getAuth() {
  if (_auth) return _auth;

  // 1) Prefer service account (works in Cloud Run without file system state).
  const sa = loadServiceAccountKey();
  if (sa) {
    const jwt = new google.auth.JWT({
      email: sa.client_email,
      key: sa.private_key,
      scopes: OAUTH_SCOPES
    });
    _auth = jwt;
    logger.info(`[sheets] service account auth ready (${sa.client_email})`);
    return _auth;
  }

  // 2) Fall back to user OAuth2 with saved refresh token.
  const oauth2Client = buildOAuthClient();

  if (!existsSync(TOKEN_PATH)) {
    throw new Error(
      `OAuth not authorized yet. 브라우저에서 ${OAUTH_REDIRECT_URI.replace('/callback', '/start')} 에 접속해 구글 로그인·동의를 먼저 완료해 주세요. (토큰 파일 경로: ${TOKEN_PATH})`
    );
  }

  let tokens;
  try {
    tokens = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to read OAuth token file ${TOKEN_PATH}: ${err.message}`);
  }
  oauth2Client.setCredentials(tokens);

  // Persist refreshed tokens automatically.
  oauth2Client.on('tokens', (newTokens) => {
    const merged = { ...tokens, ...newTokens };
    try {
      saveTokens(merged);
      tokens = merged;
    } catch (err) {
      logger.warn(`[sheets] failed to persist refreshed tokens: ${err.message}`);
    }
  });

  _auth = oauth2Client;
  logger.info('[sheets] OAuth client ready (using saved refresh token)');
  return _auth;
}

function sheets() {
  if (!_sheets) _sheets = google.sheets({ version: 'v4', auth: getAuth() });
  return _sheets;
}

function drive() {
  if (!_drive) _drive = google.drive({ version: 'v3', auth: getAuth() });
  return _drive;
}

function buildTitle({ applicationId, clientName, productName }) {
  const name = clientName || '고객';
  const product = productName || '제품';
  return `[${applicationId}] ${name} - ${product} 스펙시트`;
}

/**
 * Build the 2D array of row values + the range / formatting request list.
 *
 * Layout:
 *   Row 1: Section 1 header  ("고객 기본정보")  — merged A:C
 *   Row 2: sub-header         (label | value | (empty))
 *   Rows 3..12: clientInfo rows (label | value)
 *   Empty row
 *   Section 2 header          ("AI 생성 스펙 항목") — merged A:C
 *   Sub-header                 (항목 | 내용 | 비고)
 *   Spec items
 *   Empty row
 *   Section 3 header          ("체크리스트") — merged A:C
 *   Sub-header                 (항목 | 확인 | (empty))
 *   Checklist rows
 */
function buildSheetPayload({ application, specItems }) {
  const rows = [];
  const mergeRanges = [];
  const sectionHeaderRows = [];
  const labelColumnRows = [];

  function push(row) {
    rows.push(row);
    return rows.length - 1;
  }

  const clientInfo = [
    ['신청 ID', application.id || ''],
    ['고객명', application.name || ''],
    ['회사명', application.company || ''],
    ['연락처', application.contact || ''],
    ['이메일', application.email || ''],
    ['제품명', application.productName || ''],
    ['제품 설명', application.description || ''],
    ['희망 단가', application.targetPrice || ''],
    ['희망 MOQ', application.moq || ''],
    ['참고 URL', application.referenceUrl || '']
  ];

  const section1Header = push(['고객 기본정보', '', '']);
  mergeRanges.push({ startRow: section1Header, endRow: section1Header + 1, startCol: 0, endCol: 3 });
  sectionHeaderRows.push(section1Header);

  const section1Sub = push(['항목', '내용', '']);
  sectionHeaderRows.push(section1Sub);
  mergeRanges.push({ startRow: section1Sub, endRow: section1Sub + 1, startCol: 1, endCol: 3 });

  clientInfo.forEach(([label, value]) => {
    const idx = push([label, value, '']);
    labelColumnRows.push(idx);
    mergeRanges.push({ startRow: idx, endRow: idx + 1, startCol: 1, endCol: 3 });
  });

  push(['', '', '']);

  const section2Header = push(['AI 생성 스펙 항목', '', '']);
  mergeRanges.push({ startRow: section2Header, endRow: section2Header + 1, startCol: 0, endCol: 3 });
  sectionHeaderRows.push(section2Header);

  const section2Sub = push(['항목', '내용', '비고']);
  sectionHeaderRows.push(section2Sub);

  (specItems || []).forEach((item) => {
    const label = typeof item === 'string' ? item : item?.항목 || item?.name || '';
    if (!label) return;
    const idx = push([label, '', '']);
    labelColumnRows.push(idx);
  });

  push(['', '', '']);

  const section3Header = push(['체크리스트', '', '']);
  mergeRanges.push({ startRow: section3Header, endRow: section3Header + 1, startCol: 0, endCol: 3 });
  sectionHeaderRows.push(section3Header);

  const section3Sub = push(['항목', '확인', '']);
  sectionHeaderRows.push(section3Sub);
  mergeRanges.push({ startRow: section3Sub, endRow: section3Sub + 1, startCol: 1, endCol: 3 });

  const checklist = [
    '샘플 요청 여부',
    '인증 필요 여부',
    'OEM/ODM 여부',
    '패키징 요구사항 확인',
    '납기 일정 협의'
  ];
  checklist.forEach((item) => {
    const idx = push([item, '', '']);
    labelColumnRows.push(idx);
    mergeRanges.push({ startRow: idx, endRow: idx + 1, startCol: 1, endCol: 3 });
  });

  return { rows, mergeRanges, sectionHeaderRows, labelColumnRows };
}

function buildFormattingRequests({ sheetId, sectionHeaderRows, labelColumnRows, mergeRanges, totalRows }) {
  const requests = [];

  // Column widths: A (항목) 200, B (내용) 400, C (비고) 200
  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 },
      properties: { pixelSize: 200 },
      fields: 'pixelSize'
    }
  });
  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 },
      properties: { pixelSize: 400 },
      fields: 'pixelSize'
    }
  });
  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 },
      properties: { pixelSize: 200 },
      fields: 'pixelSize'
    }
  });

  // Merges
  mergeRanges.forEach((m) => {
    requests.push({
      mergeCells: {
        range: {
          sheetId,
          startRowIndex: m.startRow,
          endRowIndex: m.endRow,
          startColumnIndex: m.startCol,
          endColumnIndex: m.endCol
        },
        mergeType: 'MERGE_ALL'
      }
    });
  });

  // Section headers: orange background, white bold
  sectionHeaderRows.forEach((rowIdx) => {
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: rowIdx,
          endRowIndex: rowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 3
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: BRAND_ORANGE,
            textFormat: {
              foregroundColor: WHITE,
              bold: true,
              fontSize: 11
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            padding: { top: 6, bottom: 6, left: 8, right: 8 }
          }
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,padding)'
      }
    });
  });

  // Label column (col A) for all non-header rows: light gray bg, bold
  labelColumnRows.forEach((rowIdx) => {
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: rowIdx,
          endRowIndex: rowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 1
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: LIGHT_GRAY,
            textFormat: { bold: true, fontSize: 10 },
            verticalAlignment: 'MIDDLE',
            padding: { top: 4, bottom: 4, left: 8, right: 8 }
          }
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,verticalAlignment,padding)'
      }
    });
  });

  // Grid lines & wrap for all content rows
  requests.push({
    repeatCell: {
      range: {
        sheetId,
        startRowIndex: 0,
        endRowIndex: totalRows,
        startColumnIndex: 0,
        endColumnIndex: 3
      },
      cell: {
        userEnteredFormat: {
          wrapStrategy: 'WRAP'
        }
      },
      fields: 'userEnteredFormat.wrapStrategy'
    }
  });

  return requests;
}

async function shareWithAdmins(spreadsheetId, adminEmails) {
  const results = [];
  for (const email of adminEmails) {
    try {
      await drive().permissions.create({
        fileId: spreadsheetId,
        sendNotificationEmail: false,
        requestBody: { type: 'user', role: 'writer', emailAddress: email }
      });
      results.push({ email, ok: true });
    } catch (err) {
      logger.warn(`[sheets] share to ${email} failed: ${err.message}`);
      results.push({ email, ok: false, error: err.message });
    }
  }
  return results;
}

export async function createSpecSheet({ application, specItems }) {
  if (!application || !application.id) {
    throw new Error('createSpecSheet: application.id required');
  }

  const folderId = config.googleSheets.folderId;
  if (!folderId) {
    throw new Error(
      'GOOGLE_SHEETS_FOLDER_ID is required. 서비스 계정은 자체 Drive 공간이 없어 폴더 지정 없이 시트를 생성할 수 없습니다. .env 에 GOOGLE_SHEETS_FOLDER_ID 를 설정하고, 해당 폴더를 서비스 계정 이메일에 "편집자" 로 공유하세요.'
    );
  }

  const title = buildTitle({
    applicationId: application.id,
    clientName: application.name,
    productName: application.productName
  });

  const { rows, mergeRanges, sectionHeaderRows, labelColumnRows } = buildSheetPayload({
    application,
    specItems
  });

  // 1) Create empty spreadsheet directly inside the configured Drive folder.
  //    Using drive.files.create (not sheets.spreadsheets.create) because service
  //    accounts have no personal Drive quota — ownership must belong to the folder.
  const createRes = await drive().files.create({
    requestBody: {
      name: title,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [folderId]
    },
    fields: 'id'
  });
  const spreadsheetId = createRes.data.id;
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
  logger.info(`[sheets] created blank spreadsheet ${spreadsheetId} in folder ${folderId}`);

  // 2) Get the auto-created default sheet's sheetId and rename it to "스펙시트".
  const meta = await sheets().spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties(sheetId,title)'
  });
  const defaultSheet = meta.data.sheets?.[0]?.properties;
  if (!defaultSheet) {
    throw new Error(`spreadsheet ${spreadsheetId} has no sheets`);
  }
  const sheetId = defaultSheet.sheetId;

  await sheets().spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              title: '스펙시트',
              gridProperties: {
                rowCount: Math.max(rows.length + 20, 60),
                columnCount: 3
              }
            },
            fields: 'title,gridProperties(rowCount,columnCount)'
          }
        }
      ]
    }
  });

  // 3) Write values
  await sheets().spreadsheets.values.update({
    spreadsheetId,
    range: '스펙시트!A1',
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: rows }
  });

  // 4) Formatting
  const requests = buildFormattingRequests({
    sheetId,
    sectionHeaderRows,
    labelColumnRows,
    mergeRanges,
    totalRows: rows.length
  });
  if (requests.length) {
    await sheets().spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests }
    });
  }

  // 5) Share with admin emails
  const shareResults = await shareWithAdmins(spreadsheetId, config.adminEmails || []);

  logger.info(`[sheets] created spec sheet ${spreadsheetId} (${title})`);

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    shared: shareResults
  };
}
