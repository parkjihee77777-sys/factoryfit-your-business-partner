import OpenAI from 'openai';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

let _client;
function client() {
  if (!_client) {
    if (!config.openai.apiKey) throw new Error('OPENAI_API_KEY missing');
    _client = new OpenAI({ apiKey: config.openai.apiKey });
  }
  return _client;
}

function stripJsonFence(text) {
  let t = (text || '').trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  return t;
}

function buildMessages(system, user) {
  const messages = [];
  if (system && system.trim()) {
    messages.push({ role: 'system', content: system.trim() });
  }
  messages.push({ role: 'user', content: user });
  return messages;
}

export async function completeText({ system, user, maxTokens = 1024, temperature = 0.3 }) {
  const response = await client().chat.completions.create({
    model: config.openai.model,
    max_tokens: maxTokens,
    temperature,
    messages: buildMessages(system, user),
  });
  const text = response.choices?.[0]?.message?.content || '';
  return text.trim();
}

export async function completeJson({ system, user, maxTokens = 2048, temperature = 0.2, schemaHint }) {
  const sys = [
    system || '',
    'You MUST respond with a single valid JSON value only. No prose, no code fences, no trailing text.',
    schemaHint ? `Conform to this JSON shape:\n${schemaHint}` : ''
  ].filter(Boolean).join('\n\n');

  const response = await client().chat.completions.create({
    model: config.openai.model,
    max_tokens: maxTokens,
    temperature,
    messages: buildMessages(sys, user),
    response_format: { type: 'json_object' },
  });

  const raw = response.choices?.[0]?.message?.content || '';
  const clean = stripJsonFence(raw);
  try {
    return JSON.parse(clean);
  } catch (err) {
    logger.warn('OpenAI JSON parse failed, raw:', raw.slice(0, 500));
    throw new Error(`OpenAI JSON parse failed: ${err.message}`);
  }
}
