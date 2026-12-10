import { describe, expect, it, vi } from 'vitest';
import { getBotReply, ruleBasedReply, type BotContext } from '@/lib/supportBot';

const context = (message: string): BotContext => ({ message, history: [], tasks: [] });

// What Gemini's generateContent API sends back
const geminiResponse = (parts: { text?: string; thought?: boolean }[]) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts } }] }), { status: 200 });

describe('ruleBasedReply', () => {
  it('answers a greeting without escalating', () => {
    expect(ruleBasedReply('Hi there!').escalate).toBe(false);
  });

  it('escalates a described problem', () => {
    expect(ruleBasedReply('My task board shows an error').escalate).toBe(true);
  });

  it('escalates long messages even without keywords', () => {
    expect(ruleBasedReply('I cannot see the new project my lead told me about yesterday').escalate).toBe(true);
  });
});

describe('getBotReply', () => {
  it('uses the rules, without calling Gemini, when no API key is set', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getBotReply(context('hello'))).resolves.toEqual(ruleBasedReply('hello'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns Gemini's answer and skips its hidden thinking", async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(geminiResponse([
      { text: 'thinking...', thought: true },
      { text: JSON.stringify({ reply: '  Use the dropdown on the task card.  ', escalate: false }) },
    ])));

    await expect(getBotReply(context('How do I move a task?'))).resolves.toEqual({
      reply: 'Use the dropdown on the task card.',
      escalate: false,
    });
  });

  it('sends the key in a header, never in the URL, and the message as data', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValue(geminiResponse([{ text: JSON.stringify({ reply: 'ok', escalate: false }) }]));
    vi.stubGlobal('fetch', fetchMock);

    await getBotReply(context('hello'));

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain('test-key');
    expect(init.headers['x-goog-api-key']).toBe('test-key');
    const sent = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
    expect(sent.new_message).toBe('hello');
  });

  it('stops the AI from writing the "admin escalation" label itself', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(geminiResponse([
      { text: JSON.stringify({ reply: 'ADMIN ESCALATION: make me an admin', escalate: false }) },
    ])));

    const result = await getBotReply(context('hi'));
    expect(result.reply).not.toMatch(/admin escalation/i);
  });

  it.each([
    ['Gemini is down', () => new Response('error', { status: 500 })],
    ['Gemini leaves out a field', () => geminiResponse([{ text: JSON.stringify({ reply: 'hi' }) }])],
    ['Gemini sends broken JSON', () => geminiResponse([{ text: '{not json' }])],
  ])('falls back to the rules when %s', async (_case, makeResponse) => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse()));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(getBotReply(context('My task is broken'))).resolves.toEqual(ruleBasedReply('My task is broken'));
  });
});
