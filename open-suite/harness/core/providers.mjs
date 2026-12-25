// BYOK-Anbieteradapter (laufen nur in Node: Webserver oder Electron-Hauptprozess; Schlüssel erreichen nie den Browser).
// Gemeinsames Nachrichtenformat (an Anthropic angelehnt):
//   user:      [{type:'text',text} | {type:'image',mime,data} | {type:'tool_result',tool_use_id,name,content,is_error}]
//   assistant: [{type:'thinking',...} | {type:'text',text} | {type:'tool_use',id,name,input,sig?}]  + msg.provider/msg.model
// Ereignisse während des Streams: onEvent({t:'text'|'thinking'|'tool_start'|'tool_input'|'notice', ...})
// Rückgabe: {content, stop:'end'|'tool_use'|'max_tokens'|'refusal'|'error', usage:{in,out}, model}
import Anthropic from '@anthropic-ai/sdk';

// Nur für die eigenständige Datei und die iOS-App (web-local/host-local.js); Server und Desktop laufen in Node
const BROWSER = typeof window !== 'undefined';

export const EXCLUDED_ORIGIN = /(grok|x-ai|xai|qwen|qwq|deepseek|glm|chatglm|kimi|moonshot|\byi-|baichuan|minimax|internlm|hunyuan|ernie|doubao|step-?\d|bge-|baai)/i;

export const PROVIDERS = {
  anthropic: { label: 'Anthropic', base: 'https://api.anthropic.com', keyUrl: 'https://platform.claude.com/settings/keys', chat: true },
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', chat: true },
  google: { label: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', keyUrl: 'https://aistudio.google.com/apikey', chat: true },
  scaleway: { label: 'Scaleway', base: 'https://api.scaleway.ai/v1', keyUrl: 'https://console.scaleway.com/iam/api-keys', chat: true },
  elevenlabs: { label: 'ElevenLabs', base: 'https://api.elevenlabs.io', keyUrl: 'https://elevenlabs.io/app/settings/api-keys', chat: false },
  local: { label: 'Lokal (llama.cpp)', base: 'http://127.0.0.1:8088/v1', chat: true, nokey: true },
};

const ANTHROPIC_FALLBACK_MODELS = /^claude-(opus-5|opus-5-5|sonnet-5-5|fable-5-[12]|mythos-5-[12])$/;
const ANTHROPIC_ADAPTIVE = /^claude-(opus|sonnet|haiku|fable|mythos)-(5|4-[6-9])/;
const ANTHROPIC_EFFORT = /^claude-(opus-(5|4-[5-9])|sonnet-(5|4-6)|haiku-5|fable|mythos)/;

export function capsFor(provider, id, extra = {}) {
  const s = String(id).toLowerCase();
  const c = { text: true, tools: true, vision: false, thinking: false, audio: false };
  if (provider === 'anthropic') { c.vision = true; c.thinking = ANTHROPIC_ADAPTIVE.test(s); }
  else if (provider === 'openai') { c.vision = /gpt-4o|gpt-4\.1|gpt-5|^o[34]/.test(s); c.thinking = /^o\d|gpt-5/.test(s); }
  else if (provider === 'google') { c.vision = true; c.thinking = /2\.5|gemini-3/.test(s); c.audio = /gemini/.test(s); c.tools = !/gemma/.test(s); }
  else if (provider === 'scaleway') { c.vision = /pixtral|vision|gemma-3|mistral-small-3|mistral-medium/.test(s); }
  else if (provider === 'local') { c.vision = !!extra.vision; c.tools = extra.tools !== false; }
  return c;
}

// ---------- Modell-Listen (auch Schlüsseltest) ----------
export async function listModels(provider, key, { fetch: f = globalThis.fetch, base } = {}) {
  const P = PROVIDERS[provider]; if (!P) throw new Error('Unbekannter Anbieter: ' + provider);
  const b = base || P.base;
  const keep = id => !EXCLUDED_ORIGIN.test(id);
  if (provider === 'anthropic') {
    const client = new Anthropic({ apiKey: key, fetch: f, baseURL: base || undefined, maxRetries: 1, dangerouslyAllowBrowser: BROWSER });
    const out = [];
    for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name || m.id, created: m.created_at });
    return out.filter(m => keep(m.id)).map(m => ({ ...m, caps: capsFor(provider, m.id) }));
  }
  if (provider === 'google') {
    const r = await f(`${b}/models?pageSize=1000`, { headers: { 'x-goog-api-key': key } });
    if (!r.ok) throw await httpErr(r);
    const j = await r.json();
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name, ctx: m.inputTokenLimit }))
      .filter(m => keep(m.id) && /gemini|gemma/.test(m.id) && !/embedding|aqa|tts|image-generation|live|native-audio/.test(m.id))
      .map(m => ({ ...m, caps: capsFor(provider, m.id) }));
  }
  if (provider === 'elevenlabs') {
    const r = await f(`${b}/v1/models`, { headers: { 'xi-api-key': key } });
    if (!r.ok) throw await httpErr(r);
    const j = await r.json();
    return j.map(m => ({ id: m.model_id, name: m.name, tts: m.can_do_text_to_speech, caps: { text: false, tools: false, audio: true } }));
  }
  // OpenAI-kompatibel: openai, scaleway, local
  const r = await f(`${b}/models`, { headers: key ? { authorization: `Bearer ${key}` } : {} });
  if (!r.ok) throw await httpErr(r);
  const j = await r.json();
  let ms = (j.data || []).map(m => ({ id: m.id, name: m.id, created: m.created }));
  if (provider === 'openai') ms = ms.filter(m => /^(gpt-|o\d|chatgpt)/.test(m.id) && !/realtime|audio|tts|transcribe|image|embedding|moderation|search|instruct|codex-mini|-live/.test(m.id));
  if (provider === 'scaleway') ms = ms.filter(m => !/embed|whisper|voxtral|bge/.test(m.id));
  return ms.filter(m => keep(m.id)).sort((a, b) => (b.created || 0) - (a.created || 0)).map(m => ({ ...m, caps: capsFor(provider, m.id) }));
}

async function httpErr(r) {
  let body = ''; try { body = (await r.text()).slice(0, 400); } catch {}
  const e = new Error(`HTTP ${r.status}: ${body.replace(/\s+/g, ' ')}`); e.status = r.status; return e;
}

// ---------- Werkzeugschema → Anbieterformat ----------
const toolsAnthropic = (tools, streaming) => tools.map(t => ({ name: t.name, description: t.description, input_schema: t.schema, ...(streaming ? { eager_input_streaming: true } : {}) }));
const toolsOpenAI = tools => tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } }));
const toolsGemini = tools => [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: t.schema })) }];

// ---------- Nachrichten → Anbieterformat ----------
function msgsAnthropic(messages, model) {
  return messages.map(m => ({
    role: m.role,
    content: m.content.flatMap(b => {
      if (b.type === 'text') return b.text ? [{ type: 'text', text: b.text }] : [];
      if (b.type === 'image') return [{ type: 'image', source: { type: 'base64', media_type: b.mime, data: b.data } }];
      if (b.type === 'tool_use') return [{ type: 'tool_use', id: b.id, name: b.name, input: b.input ?? {} }];
      if (b.type === 'tool_result') return [{ type: 'tool_result', tool_use_id: b.tool_use_id, content: resultBlocksAnthropic(b.content), ...(b.is_error ? { is_error: true } : {}) }];
      // Denkblöcke unverändert zurückgeben (die API verwirft unlesbare Blöcke selbst); fremde Anbieter: weglassen
      if ((b.type === 'thinking' || b.type === 'redacted_thinking') && m.provider === 'anthropic') { const { _ui, ...raw } = b; return [raw]; }
      return [];
    }),
  })).filter(m => m.content.length);
}
function resultBlocksAnthropic(c) {
  if (typeof c === 'string') return c;
  return c.map(x => x.type === 'image' ? { type: 'image', source: { type: 'base64', media_type: x.mime, data: x.data } } : { type: 'text', text: x.text });
}
const resultText = c => typeof c === 'string' ? c : c.filter(x => x.type === 'text').map(x => x.text).join('\n');

function msgsOpenAI(messages, system) {
  const out = [{ role: 'system', content: system }];
  for (const m of messages) {
    if (m.role === 'user') {
      const results = m.content.filter(b => b.type === 'tool_result');
      for (const r of results) out.push({ role: 'tool', tool_call_id: r.tool_use_id, content: (r.is_error ? 'FEHLER: ' : '') + resultText(r.content) });
      const parts = m.content.filter(b => b.type === 'text' || b.type === 'image')
        .map(b => b.type === 'text' ? { type: 'text', text: b.text } : { type: 'image_url', image_url: { url: `data:${b.mime};base64,${b.data}` } });
      // Bilder aus Werkzeugergebnissen (z. B. Screenshot) als Nutzerinhalt nachreichen
      for (const r of results) if (Array.isArray(r.content)) for (const x of r.content) if (x.type === 'image') parts.push({ type: 'image_url', image_url: { url: `data:${x.mime};base64,${x.data}` } });
      if (parts.length) out.push({ role: 'user', content: parts.length === 1 && parts[0].type === 'text' ? parts[0].text : parts });
    } else {
      const text = m.content.filter(b => b.type === 'text').map(b => b.text).join('');
      const calls = m.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }));
      out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    }
  }
  // Viele Chat-Vorlagen (z. B. llama.cpp/Jinja) verlangen abwechselnde Rollen: aufeinanderfolgende Nutzer-
  // nachrichten (etwa nach einem abgebrochenen Lauf) zusammenführen
  const merged = [];
  for (const m of out) {
    const p = merged[merged.length - 1];
    if (p && p.role === 'user' && m.role === 'user') {
      const parts = x => typeof x === 'string' ? [{ type: 'text', text: x }] : x;
      p.content = [...parts(p.content), ...parts(m.content)];
    } else merged.push(m);
  }
  return merged;
}

function msgsGemini(messages) {
  const names = {};
  for (const m of messages) for (const b of m.content) if (b.type === 'tool_use') names[b.id] = b.name;
  return messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: m.content.flatMap(b => {
      if (b.type === 'text') return b.text ? [{ text: b.text, ...(b.sig && m.provider === 'google' ? { thoughtSignature: b.sig } : {}) }] : [];
      if (b.type === 'image') return [{ inlineData: { mimeType: b.mime, data: b.data } }];
      if (b.type === 'tool_use') return [{ functionCall: { name: b.name, args: b.input ?? {} }, ...(b.sig && m.provider === 'google' ? { thoughtSignature: b.sig } : {}) }];
      if (b.type === 'tool_result') {
        const parts = [{ functionResponse: { name: b.name || names[b.tool_use_id] || 'tool', response: b.is_error ? { error: resultText(b.content) } : { result: resultText(b.content) } } }];
        if (Array.isArray(b.content)) for (const x of b.content) if (x.type === 'image') parts.push({ inlineData: { mimeType: x.mime, data: x.data } });
        return parts;
      }
      return [];
    }),
  })).filter(m => m.parts.length);
}

// ---------- SSE-Leser ----------
async function* sse(res) {
  const dec = new TextDecoder(); let buf = '';
  // WebKit kann ReadableStream (noch) nicht mit for-await lesen
  const it = res.body[Symbol.asyncIterator] ? res.body : (async function* (r) { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } })(res.body.getReader());
  for await (const chunk of it) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0 || (i = buf.indexOf('\r\n\r\n')) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + (buf[i] === '\r' ? 4 : 2));
      const data = raw.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
      if (data) yield data;
    }
  }
}

// ---------- Streaming-Chat ----------
/**
 * req: {provider, key, model, system, messages, tools, maxTokens, effort, signal, fetch, base}
 */
export async function chatStream(req, onEvent = () => {}) {
  const fn = { anthropic: streamAnthropic, google: streamGemini, openai: streamOpenAI, scaleway: streamOpenAI, local: streamOpenAI }[req.provider];
  if (!fn) throw new Error(`Anbieter ${req.provider} unterstützt keinen Chat.`);
  return fn(req, onEvent);
}

async function streamAnthropic(req, onEvent) {
  const client = new Anthropic({ apiKey: req.key, fetch: req.fetch, baseURL: req.base || undefined, maxRetries: 2, dangerouslyAllowBrowser: BROWSER, timeout: 10 * 60 * 1000 });
  const model = req.model;
  const params = {
    model, max_tokens: req.maxTokens || 32000, system: req.system,
    messages: msgsAnthropic(req.messages, model),
  };
  if (req.tools?.length) params.tools = toolsAnthropic(req.tools, true);
  if (ANTHROPIC_ADAPTIVE.test(model)) params.thinking = { type: 'adaptive', display: 'summarized' };
  if (ANTHROPIC_EFFORT.test(model)) params.output_config = { effort: req.effort || 'high' };
  const useFallback = ANTHROPIC_FALLBACK_MODELS.test(model);
  if (useFallback) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
  const stream = useFallback ? client.beta.messages.stream(params, { signal: req.signal }) : client.messages.stream(params, { signal: req.signal });
  const blocks = {};
  for await (const ev of stream) {
    if (ev.type === 'content_block_start') {
      blocks[ev.index] = ev.content_block.type;
      if (ev.content_block.type === 'tool_use') onEvent({ t: 'tool_start', id: ev.content_block.id, name: ev.content_block.name });
    } else if (ev.type === 'content_block_delta') {
      const d = ev.delta;
      if (d.type === 'text_delta') onEvent({ t: 'text', d: d.text });
      else if (d.type === 'thinking_delta') onEvent({ t: 'thinking', d: d.thinking });
      else if (d.type === 'input_json_delta') onEvent({ t: 'tool_input', d: d.partial_json });
    }
  }
  const msg = await stream.finalMessage();
  const content = msg.content.map(b => b.type === 'tool_use' ? { type: 'tool_use', id: b.id, name: b.name, input: b.input } : b);
  const stopMap = { end_turn: 'end', tool_use: 'tool_use', max_tokens: 'max_tokens', refusal: 'refusal', stop_sequence: 'end', pause_turn: 'pause' };
  if (msg.stop_reason === 'refusal') onEvent({ t: 'notice', level: 'warn', text: `Das Modell hat die Anfrage abgelehnt${msg.stop_details?.category ? ` (Kategorie: ${msg.stop_details.category})` : ''}. Ersatzmodelle waren ${useFallback ? 'aktiv' : 'nicht verfügbar'}.` });
  if (msg.model && msg.model !== model) onEvent({ t: 'notice', level: 'info', text: `Antwort kam vom Ersatzmodell ${msg.model}.` });
  return { content, stop: stopMap[msg.stop_reason] || msg.stop_reason || 'end', usage: { in: msg.usage?.input_tokens || 0, out: msg.usage?.output_tokens || 0, cacheRead: msg.usage?.cache_read_input_tokens || 0 }, model: msg.model || model };
}

async function streamOpenAI(req, onEvent) {
  const f = req.fetch || globalThis.fetch;
  const base = req.base || PROVIDERS[req.provider].base;
  const body = { model: req.model, stream: true, messages: msgsOpenAI(req.messages, req.system) };
  if (req.provider !== 'local') body.stream_options = { include_usage: true };
  if (req.provider === 'openai') body.max_completion_tokens = req.maxTokens || 32000; else body.max_tokens = req.maxTokens || 8192;
  if (req.tools?.length) body.tools = toolsOpenAI(req.tools);
  if (req.provider === 'openai' && req.effort && capsFor('openai', req.model).thinking) body.reasoning_effort = ({ max: 'high', xhigh: 'high' })[req.effort] || req.effort;
  const r = await f(`${base}/chat/completions`, { method: 'POST', signal: req.signal, headers: { 'content-type': 'application/json', ...(req.key ? { authorization: `Bearer ${req.key}` } : {}) }, body: JSON.stringify(body) });
  if (!r.ok) throw await httpErr(r);
  let text = '', finish = null, usage = {}; const calls = [];
  for await (const data of sse(r)) {
    if (data === '[DONE]') break;
    let j; try { j = JSON.parse(data); } catch { continue; }
    if (j.usage) usage = { in: j.usage.prompt_tokens || 0, out: j.usage.completion_tokens || 0 };
    const ch = j.choices?.[0]; if (!ch) continue;
    const d = ch.delta || {};
    if (d.reasoning_content) onEvent({ t: 'thinking', d: d.reasoning_content });
    if (d.content) { text += d.content; onEvent({ t: 'text', d: d.content }); }
    for (const tc of d.tool_calls || []) {
      const c = calls[tc.index] ||= { id: tc.id || `call_${tc.index}_${Date.now()}`, name: '', args: '' };
      if (tc.id) c.id = tc.id;
      if (tc.function?.name) { c.name += tc.function.name; onEvent({ t: 'tool_start', id: c.id, name: c.name }); }
      if (tc.function?.arguments) { c.args += tc.function.arguments; onEvent({ t: 'tool_input', d: tc.function.arguments }); }
    }
    if (ch.finish_reason) finish = ch.finish_reason;
  }
  const content = [];
  if (text) content.push({ type: 'text', text });
  for (const c of calls.filter(Boolean)) { let input = {}; let bad = false; try { input = c.args ? JSON.parse(c.args) : {}; } catch { bad = true; } content.push({ type: 'tool_use', id: c.id, name: c.name, input, ...(bad ? { invalid: c.args } : {}) }); }
  const stop = calls.length ? 'tool_use' : ({ stop: 'end', length: 'max_tokens', content_filter: 'refusal' })[finish] || 'end';
  return { content, stop, usage, model: req.model };
}

async function streamGemini(req, onEvent) {
  const f = req.fetch || globalThis.fetch;
  const base = req.base || PROVIDERS.google.base;
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: msgsGemini(req.messages),
    generationConfig: { maxOutputTokens: req.maxTokens || 32000, ...(capsFor('google', req.model).thinking ? { thinkingConfig: { includeThoughts: true } } : {}) },
  };
  if (req.tools?.length && capsFor('google', req.model).tools) body.tools = toolsGemini(req.tools);
  const r = await f(`${base}/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`, { method: 'POST', signal: req.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': req.key }, body: JSON.stringify(body) });
  if (!r.ok) throw await httpErr(r);
  const content = []; let finish = null, usage = {}, lastText = null;
  for await (const data of sse(r)) {
    let j; try { j = JSON.parse(data); } catch { continue; }
    if (j.usageMetadata) usage = { in: j.usageMetadata.promptTokenCount || 0, out: (j.usageMetadata.candidatesTokenCount || 0) + (j.usageMetadata.thoughtsTokenCount || 0) };
    const cand = j.candidates?.[0]; if (!cand) { if (j.promptFeedback?.blockReason) finish = 'SAFETY'; continue; }
    for (const p of cand.content?.parts || []) {
      if (p.thought && p.text) { onEvent({ t: 'thinking', d: p.text }); continue; }
      if (p.text != null) {
        onEvent({ t: 'text', d: p.text });
        if (!lastText) { lastText = { type: 'text', text: '' }; content.push(lastText); }
        lastText.text += p.text; if (p.thoughtSignature) lastText.sig = p.thoughtSignature;
      } else if (p.functionCall) {
        const id = `g_${Date.now().toString(36)}_${content.length}`;
        onEvent({ t: 'tool_start', id, name: p.functionCall.name });
        content.push({ type: 'tool_use', id, name: p.functionCall.name, input: p.functionCall.args || {}, ...(p.thoughtSignature ? { sig: p.thoughtSignature } : {}) });
        lastText = null;
      } else if (p.thoughtSignature && lastText) lastText.sig = p.thoughtSignature;
    }
    if (cand.finishReason) finish = cand.finishReason;
  }
  const hasTools = content.some(b => b.type === 'tool_use');
  const stop = hasTools ? 'tool_use' : ({ STOP: 'end', MAX_TOKENS: 'max_tokens', SAFETY: 'refusal', RECITATION: 'refusal', PROHIBITED_CONTENT: 'refusal' })[finish] || 'end';
  if (stop === 'refusal') onEvent({ t: 'notice', level: 'warn', text: `Gemini hat die Antwort blockiert (${finish}).` });
  return { content, stop, usage, model: req.model };
}

// ---------- ElevenLabs: Sprache ----------
export async function tts({ key, text, voice, model = 'eleven_flash_v2_5', format = 'mp3_44100_128', fetch: f = globalThis.fetch, signal }) {
  const r = await f(`${PROVIDERS.elevenlabs.base}/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=${format}`, { method: 'POST', signal, headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: model, language_code: 'de' }) });
  if (!r.ok) throw await httpErr(r);
  return new Uint8Array(await r.arrayBuffer());
}
export async function stt({ key, audio, mime = 'audio/webm', model = 'scribe_v1', fetch: f = globalThis.fetch }) {
  const fd = new FormData(); fd.append('model_id', model); fd.append('language_code', 'deu'); fd.append('file', new Blob([audio], { type: mime }), 'audio');
  const r = await f(`${PROVIDERS.elevenlabs.base}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key }, body: fd });
  if (!r.ok) throw await httpErr(r);
  return r.json();
}
export async function voices({ key, fetch: f = globalThis.fetch }) {
  const r = await f(`${PROVIDERS.elevenlabs.base}/v2/voices?page_size=100`, { headers: { 'xi-api-key': key } });
  if (!r.ok) throw await httpErr(r);
  return (await r.json()).voices.map(v => ({ id: v.voice_id, name: v.name, lang: v.labels?.language }));
}

/** Schlüsseltest: echter, günstiger Aufruf (Modellliste). */
export async function testKey(provider, key, opts = {}) {
  const t0 = Date.now();
  const models = await listModels(provider, key, opts);
  return { ok: true, ms: Date.now() - t0, count: models.length, sample: models.slice(0, 5).map(m => m.id) };
}
