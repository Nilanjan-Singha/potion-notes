/**
 * Zero-dependency multi-provider AI Chat engine for Potion.
 * Supports OpenAI / Codex, Anthropic Claude, Google Gemini, OpenRouter,
 * and Custom OpenAI-compatible endpoints (Ollama, Groq, LM Studio, etc.).
 */

export async function runAiChat(payload) {
  const {
    provider = 'openai',
    apiKey = '',
    model = '',
    baseUrl = '',
    systemPrompt = '',
    messages = [],
  } = payload || {};

  const cleanKey = String(apiKey || '').trim();
  const cleanMessages = Array.isArray(messages)
    ? messages
        .filter((m) => m && typeof m.content === 'string' && m.content.trim())
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content.trim(),
        }))
    : [];

  if (cleanMessages.length === 0) {
    throw new Error('Empty message.');
  }

  if (provider !== 'custom' && !cleanKey) {
    throw new Error(`Add your ${provider.toUpperCase()} API key in Settings → AI Assistant.`);
  }

  // 1. Anthropic Claude Messages API
  if (provider === 'claude') {
    const modelId = model || 'claude-3-5-sonnet-latest';
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cleanKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 2048,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: cleanMessages,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Claude HTTP ${resp.status}`);
    }
    const reply = Array.isArray(data.content)
      ? data.content.map((c) => c.text || '').join('\n').trim()
      : '';
    return { reply: reply || '(No response)', model: modelId };
  }

  // 2. Google Gemini generateContent API
  if (provider === 'gemini') {
    const modelId = model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const contents = cleanMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts.map((p) => p.text || '').join('\n').trim();
    return { reply: reply || '(No response)', model: modelId };
  }

  // 3. OpenAI / Codex / OpenRouter / Custom OpenAI-Compatible
  let endpoint = 'https://api.openai.com/v1/chat/completions';
  let modelId = model || 'gpt-4o-mini';
  const headers = {
    'Content-Type': 'application/json',
    ...(cleanKey ? { Authorization: `Bearer ${cleanKey}` } : {}),
  };

  if (provider === 'openrouter') {
    endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    modelId = model || 'openai/gpt-4o-mini';
    headers['HTTP-Referer'] = 'https://potion.app';
    headers['X-Title'] = 'Potion Notes';
  } else if (provider === 'custom') {
    const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!cleanBase) {
      throw new Error('Enter a Base URL for your Custom AI provider in Settings → AI Assistant.');
    }
    endpoint = cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;
    modelId = model || 'llama3.2';
  }

  const fullMessages = [
    ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
    ...cleanMessages,
  ];

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: modelId,
      messages: fullMessages,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error?.message || `${provider} HTTP ${resp.status}`);
  }
  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  return { reply: reply || '(No response)', model: modelId };
}
