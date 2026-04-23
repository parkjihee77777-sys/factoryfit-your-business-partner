import { Router } from 'express';
import { existsSync, readFileSync } from 'fs';
import {
  buildOAuthClient,
  saveTokens,
  OAUTH_SCOPES,
  TOKEN_PATH
} from '../services/googleSheetsService.js';
import { logger } from '../utils/logger.js';

const router = Router();

/**
 * GET /oauth/start
 *   사장님 본인 구글 계정으로 동의받기 위한 consent URL 로 리다이렉트.
 *   prompt=consent 강제 → refresh_token 이 항상 포함되도록.
 */
router.get('/start', (_req, res, next) => {
  try {
    const oauth2Client = buildOAuthClient();
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: OAUTH_SCOPES,
      include_granted_scopes: true
    });
    logger.info(`[oauth] redirecting to consent URL`);
    res.redirect(url);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /oauth/callback?code=...
 *   동의 후 구글이 여기로 리디렉트. code 를 토큰으로 교환해 파일에 저장.
 */
router.get('/callback', async (req, res, next) => {
  try {
    const code = req.query.code;
    if (!code) {
      return res
        .status(400)
        .send('<p>❌ OAuth 콜백에 code 파라미터가 없습니다. /oauth/start 부터 다시 시작해 주세요.</p>');
    }

    const oauth2Client = buildOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    saveTokens(tokens);

    const hasRefresh = Boolean(tokens.refresh_token);
    res
      .status(200)
      .set('Content-Type', 'text/html; charset=utf-8')
      .send(
        `<html><body style="font-family:system-ui;padding:40px;max-width:640px;margin:0 auto;">
          <h2>✅ OAuth 인증 완료</h2>
          <p>토큰이 <code>${TOKEN_PATH}</code> 에 저장되었습니다.</p>
          <p>refresh_token 포함 여부: <b>${hasRefresh ? '있음' : '없음 (재인증 필요할 수 있음)'}</b></p>
          <p>이 창을 닫고 대시보드에서 <b>스펙시트 생성</b>을 다시 시도하세요.</p>
        </body></html>`
      );
  } catch (err) {
    logger.error('[oauth] callback failed:', err);
    next(err);
  }
});

/**
 * GET /oauth/status
 *   현재 토큰 파일이 있는지, refresh_token 이 있는지 확인하는 헬스체크.
 */
router.get('/status', (_req, res) => {
  try {
    if (!existsSync(TOKEN_PATH)) {
      return res.json({ authorized: false, tokenPath: TOKEN_PATH });
    }
    const tokens = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
    res.json({
      authorized: true,
      hasRefreshToken: Boolean(tokens.refresh_token),
      scope: tokens.scope || null,
      expiryDate: tokens.expiry_date || null,
      tokenPath: TOKEN_PATH
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
