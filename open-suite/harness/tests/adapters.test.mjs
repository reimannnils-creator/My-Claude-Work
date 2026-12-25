// Prüft, dass jeder Chat-Adapter den versionierten Systemprompt an der richtigen Stelle sendet,
// Werkzeuge, Bilder, Denkblöcke und Werkzeugergebnisse korrekt übersetzt und Streams richtig zusammensetzt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatStream, listModels, EXCLUDED_ORIGIN } from '../core/providers.mjs';
import { buildSystemPrompt, PROMPT_VERSION, template } from '../core/systemprompt.mjs';
import { TOOL_DEFS } from '../core/tools.mjs';

const SYSTEM = buildSystemPrompt({ host: 'Test', platform: 'linux', model: { id: 'm', provider: 'P', caps: { tools: true } }, tools: [{ name: 'read_file', description: 'liest', permission: 'auto' }], permissions: { mode: 'ask' } });
const tools = TOOL_DEFS.filter(t => t.name === 'read_file');
const messages = [
  { role: 'user', content: [{ type: 'image', mime: 'image/png', data: 'AAAA' }, { type: 'text', text: 'Hallo' }] },
  { role: 'assistant', provider: 'anthropic', content: [{ type: 'thinking', thinking: 'x', signature: 'sig' }, { type: 'text', text: 'Ich lese.' }, { type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'a' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', name: 'read_file', content: 'Inhalt' }] },
];
const sseBody = events => new Response(new ReadableStream({ start(c) { for (const e of events) c.enqueue(new TextEncoder().encode(e)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
function mock(respond) { const calls = []; const f = async (url, init) => { calls.push({ url: String(url), init, body: init?.body ? JSON.parse(init.body) : null, headers: new Headers(init?.headers) }); return respond(String(url)); }; f.calls = calls; return f; }

test('Systemprompt: Vorlage versioniert, Platzhalter vollständig ersetzt, Laufzeitdaten enthalten', () => {
  assert.equal(PROMPT_VERSION, '1.3.0');
  assert.match(template(), /\{\{tools\}\}/);
  assert.doesNotMatch(SYSTEM, /\{\{|<!--/);
  assert.match(SYSTEM, /^Du bist OpenHarness/);
  assert.match(SYSTEM, /read_file: liest \[ohne Rückfrage\]/);
  assert.match(SYSTEM, /<laufzeit version="1.3.0">/);
  assert.match(SYSTEM, /Kein Projektordner freigegeben/);
});

test('Anthropic (offizielles SDK): system-Parameter, adaptives Denken, Fallbacks, Denkblöcke unverändert', async () => {
  const f = mock(() => sseBody([
    'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"claude-opus-5-5","content":[],"stop_reason":null,"usage":{"input_tokens":10,"output_tokens":0}}}\n\n',
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hal"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"lo"}}\n\n',
    'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ]));
  let text = '';
  const r = await chatStream({ provider: 'anthropic', key: 'sk-test', model: 'claude-opus-5-5', system: SYSTEM, messages, tools, fetch: f }, e => { if (e.t === 'text') text += e.d; });
  const b = f.calls[0].body;
  assert.match(f.calls[0].url, /\/v1\/messages/);
  assert.equal(b.system, SYSTEM);
  assert.ok(!b.messages.some(m => m.role === 'system'));
  assert.deepEqual(b.thinking, { type: 'adaptive', display: 'summarized' });
  assert.equal(b.fallbacks, 'default');
  assert.match(f.calls[0].headers.get('anthropic-beta') || '', /server-side-fallback-2026-07-01/);
  assert.equal(b.tools[0].eager_input_streaming, true);
  assert.deepEqual(b.messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } });
  assert.deepEqual(b.messages[1].content[0], { type: 'thinking', thinking: 'x', signature: 'sig' });
  assert.equal(b.messages[2].content[0].type, 'tool_result');
  assert.ok(f.calls[0].headers.get('x-api-key') === 'sk-test' || f.calls[0].headers.get('authorization') === 'Bearer sk-test');
  assert.equal(text, 'Hallo'); assert.equal(r.stop, 'end'); assert.equal(r.content[0].text, 'Hallo');
});

test('Anthropic: Ablehnung (refusal) wird gemeldet', async () => {
  const f = mock(() => sseBody([
    'event: message_start\ndata: {"type":"message_start","message":{"id":"m","type":"message","role":"assistant","model":"claude-opus-5-5","content":[],"stop_reason":null,"usage":{"input_tokens":1,"output_tokens":0}}}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"refusal","stop_details":{"type":"refusal","category":"cyber"}},"usage":{"output_tokens":0}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ]));
  const notes = [];
  const r = await chatStream({ provider: 'anthropic', key: 'k', model: 'claude-opus-5-5', system: SYSTEM, messages: [messages[0]], fetch: f }, e => e.t === 'notice' && notes.push(e.text));
  assert.equal(r.stop, 'refusal'); assert.ok(notes.length);
});

for (const provider of ['openai', 'scaleway', 'local']) {
  test(`${provider} (OpenAI-kompatibel): system als erste Nachricht, Werkzeuge, Bild-URL, Werkzeugaufruf-Stream`, async () => {
    const f = mock(() => sseBody([
      'data: {"choices":[{"delta":{"content":"Ok"}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"read_file","arguments":"{\\"pa"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"th\\":\\"x\\"}"}}]},"finish_reason":"tool_calls"}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\n', 'data: [DONE]\n\n',
    ]));
    const r = await chatStream({ provider, key: provider === 'local' ? null : 'k', model: 'mod', system: SYSTEM, messages, tools, fetch: f, base: 'http://x/v1' });
    const b = f.calls[0].body;
    assert.equal(f.calls[0].url, 'http://x/v1/chat/completions');
    assert.deepEqual(b.messages[0], { role: 'system', content: SYSTEM });
    assert.equal(b.messages.filter(m => m.role === 'system').length, 1);
    assert.equal(b.tools[0].function.name, 'read_file');
    assert.equal(b.messages[1].content[0].image_url.url, 'data:image/png;base64,AAAA');
    assert.equal(b.messages[2].tool_calls[0].function.arguments, '{"path":"a"}');
    assert.deepEqual(b.messages[3], { role: 'tool', tool_call_id: 't1', content: 'Inhalt' });
    assert.ok(!JSON.stringify(b).includes('"thinking"'));
    assert.equal(r.stop, 'tool_use'); assert.deepEqual(r.content[1].input, { path: 'x' });
  });
}

test('Google Gemini: systemInstruction, functionDeclarations, inlineData, functionResponse, Denk-Signatur', async () => {
  const f = mock(() => sseBody([
    'data: {"candidates":[{"content":{"parts":[{"text":"Ja","thoughtSignature":"S1"}]}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"read_file","args":{"path":"b"}},"thoughtSignature":"S2"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":4,"candidatesTokenCount":2}}\n\n',
  ]));
  const r = await chatStream({ provider: 'google', key: 'AIzaTEST', model: 'gemini-3-pro', system: SYSTEM, messages, tools, fetch: f });
  const b = f.calls[0].body;
  assert.match(f.calls[0].url, /models\/gemini-3-pro:streamGenerateContent\?alt=sse$/);
  assert.equal(f.calls[0].headers.get('x-goog-api-key'), 'AIzaTEST');
  assert.deepEqual(b.systemInstruction, { parts: [{ text: SYSTEM }] });
  assert.ok(!b.contents.some(c => c.role === 'system'));
  assert.equal(b.tools[0].functionDeclarations[0].name, 'read_file');
  assert.deepEqual(b.contents[0].parts[0], { inlineData: { mimeType: 'image/png', data: 'AAAA' } });
  assert.equal(b.contents[1].role, 'model');
  assert.equal(b.contents[2].parts[0].functionResponse.name, 'read_file');
  assert.equal(r.stop, 'tool_use'); assert.equal(r.content[1].sig, 'S2'); assert.equal(r.content[0].sig, 'S1');
});

test('Modelllisten: Herkunftsregel filtert ausgeschlossene Modelle', async () => {
  assert.ok(EXCLUDED_ORIGIN.test('qwen3-235b') && EXCLUDED_ORIGIN.test('deepseek-r1') && EXCLUDED_ORIGIN.test('grok-4'));
  assert.ok(!EXCLUDED_ORIGIN.test('mistral-small-3.2-24b-instruct-2506') && !EXCLUDED_ORIGIN.test('gpt-oss-120b') && !EXCLUDED_ORIGIN.test('gemma-3-27b-it'));
  const f = mock(() => Response.json({ data: [{ id: 'qwen3-coder' }, { id: 'mistral-small-3.2' }, { id: 'llama-3.3-70b-instruct' }, { id: 'bge-multilingual-gemma2' }] }));
  const ms = await listModels('scaleway', 'k', { fetch: f });
  assert.deepEqual(ms.map(m => m.id).sort(), ['llama-3.3-70b-instruct', 'mistral-small-3.2']);
});
