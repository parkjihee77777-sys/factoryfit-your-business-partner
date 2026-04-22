import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

let _client;
function client() {
  if (!_client) {
    if (!config.claude.apiKey) throw new Error('ANTHROPIC_API_KEY missing');
    _client = new Anthropic({ apiKey: config.claude.apiKey });
  }
  return _client;
}

function extractText(message) {
  if (!message || !Array.isArray(message.content)) return '';
  return message.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n')
    .trim();
}

function stripJsonFence(text) {
  let t = text.trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  return t;
}

export async function completeText({ system, user, maxTokens = 1024, temperature = 0.3 }) {
  const msg = await client().messages.create({
    model: config.claude.model,
    max_tokens: maxTokens,
    temperature,
    system: system || undefined,
    messages: [{ role: 'user', content: user }]
  });
  return extractText(msg);
}

export async function completeJson({ system, user, maxTokens = 2048, temperature = 0.2, schemaHint }) {
  const sys = [
    system || '',
    'You MUST respond with a single valid JSON value only. No prose, no code fences, no trailing text.',
    schemaHint ? `Conform to this JSON shape:\n${schemaHint}` : ''
  ].filter(Boolean).join('\n\n');

  const raw = await completeText({ system: sys, user, maxTokens, temperature });
  const clean = stripJsonFence(raw);
  try {
    return JSON.parse(clean);
  } catch (err) {
    logger.warn('Claude JSON parse failed, raw:', raw.slice(0, 500));
    throw new Error(`Claude JSON parse failed: ${err.message}`);
  }
}
