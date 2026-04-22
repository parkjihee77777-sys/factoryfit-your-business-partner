import nodemailer from 'nodemailer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.resolve(__dirname, '../emailTemplates');

let _transport;
function transport() {
  if (_transport) return _transport;
  if (!config.smtp.host || !config.smtp.user) {
    logger.warn('SMTP not configured — emails will be skipped');
    _transport = null;
    return null;
  }
  _transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: config.smtp.pass }
  });
  return _transport;
}

function renderTemplate(tpl, vars) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
    const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), vars);
    return v == null ? '' : String(v);
  });
}

export async function sendEmail({ to, subject, template, vars = {} }) {
  if (!to) return { ok: false, error: 'no_recipient' };

  const t = transport();
  if (!t) return { ok: false, skipped: true, reason: 'smtp_not_configured' };

  const tplPath = path.join(TEMPLATE_DIR, `${template}.html`);
  let html;
  try {
    html = await fs.readFile(tplPath, 'utf-8');
  } catch (err) {
    logger.error('Email template not found:', tplPath);
    return { ok: false, error: `template_missing:${template}` };
  }

  const mergedVars = { site: config.urls.site, dashboard: config.urls.dashboard, ...vars };
  const body = renderTemplate(html, mergedVars);

  try {
    const info = await t.sendMail({
      from: config.smtp.from,
      to,
      subject,
      html: body
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    logger.error('Email send failed:', err);
    return { ok: false, error: err.message };
  }
}
