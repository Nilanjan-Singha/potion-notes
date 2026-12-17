/**
 * Zero-dependency multi-provider AI Chat engine for Potion.
 * Supports OpenAI / Codex, Anthropic Claude, Google Gemini, OpenRouter,
 * and Custom OpenAI-compatible endpoints (Ollama, Groq, LM Studio, etc.),
 * including native function/tool calling across all providers.
 */

function safeJsonParse(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw || '{}'));
  } catch {
    return {};
  }
}

export async function runAiChat(payload) {
  const {
    provider = 'openai',
    apiKey = '',
    model = '',
    baseUrl = '',
    systemPrompt = '',
    messages = [],
    tools = [],
  } = payload || {};

  const cleanKey = String(apiKey || '').trim();
  const rawMessages = Array.isArray(messages) ? messages : [];
  const validMessages = rawMessages.filter((m) => {
    if (!m) return false;
    if (m.role === 'tool') return Boolean(m.toolCallId || m.toolName);
    if (m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0) return true;
    return typeof m.content === 'string' && m.content.trim().length > 0;
  });

  if (validMessages.length === 0) {
    throw new Error('Empty message.');
  }

  if (provider !== 'custom' && !cleanKey) {
    throw new Error(`Add your ${provider.toUpperCase()} API key in Settings → AI Assistant.`);
  }

  const cleanTools = Array.isArray(tools)
    ? tools.filter((t) => t && t.name && t.parameters)
    : [];

  // 1. Anthropic Claude Messages API
  if (provider === 'claude') {
    const modelId = model || 'claude-3-5-sonnet-latest';
    const claudeMessages = validMessages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: m.toolCallId || 'tool_0',
              content: String(m.content || ''),
            },
          ],
        };
      }
      if (m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0) {
        const blocks = [];
        if (m.content && m.content.trim()) {
          blocks.push({ type: 'text', text: m.content.trim() });
        }
        for (const tc of m.toolCalls) {
          blocks.push({
            type: 'tool_use',
            id: tc.id || `tc_${Date.now()}`,
            name: tc.name,
            input: tc.arguments || {},
          });
        }
        return { role: 'assistant', content: blocks };
      }
      return {
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || '').trim(),
      };
    });

    const body = {
      model: modelId,
      max_tokens: 2048,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: claudeMessages,
      ...(cleanTools.length > 0
        ? {
            tools: cleanTools.map((t) => ({
              name: t.name,
              description: t.description || '',
              input_schema: t.parameters,
            })),
          }
        : {}),
    };

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cleanKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Claude HTTP ${resp.status}`);
    }
    const contentBlocks = Array.isArray(data.content) ? data.content : [];
    const reply = contentBlocks
      .filter((c) => c.type === 'text')
      .map((c) => c.text || '')
      .join('\n')
      .trim();
    const toolCalls = contentBlocks
      .filter((c) => c.type === 'tool_use')
      .map((c) => ({
        id: c.id || `tc_${Date.now()}`,
        name: c.name,
        arguments: safeJsonParse(c.input),
      }));
    return {
      reply: reply || (toolCalls.length ? '' : '(No response)'),
      model: modelId,
      ...(toolCalls.length ? { toolCalls } : {}),
    };
  }

  // 2. Google Gemini generateContent API
  if (provider === 'gemini') {
    const modelId = model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const contents = validMessages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: m.toolName || 'tool',
                response: { result: String(m.content || '') },
              },
            },
          ],
        };
      }
      if (m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0) {
        const parts = [];
        if (m.content && m.content.trim()) parts.push({ text: m.content.trim() });
        for (const tc of m.toolCalls) {
          parts.push({
            functionCall: {
              name: tc.name,
              args: tc.arguments || {},
            },
          });
        }
        return { role: 'model', parts };
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '').trim() }],
      };
    });

    const body = {
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
      contents,
      ...(cleanTools.length > 0
        ? {
            tools: [
              {
                functionDeclarations: cleanTools.map((t) => ({
                  name: t.name,
                  description: t.description || '',
                  parameters: t.parameters,
                })),
              },
            ],
          }
        : {}),
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text)
      .join('\n')
      .trim();
    const toolCalls = parts
      .filter((p) => p.functionCall && p.functionCall.name)
      .map((p, idx) => ({
        id: `gem_${Date.now()}_${idx}`,
        name: p.functionCall.name,
        arguments: safeJsonParse(p.functionCall.args),
      }));
    return {
      reply: reply || (toolCalls.length ? '' : '(No response)'),
      model: modelId,
      ...(toolCalls.length ? { toolCalls } : {}),
    };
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

  const oaiMessages = [
    ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
    ...validMessages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool',
          tool_call_id: m.toolCallId || 'call_0',
          content: String(m.content || ''),
        };
      }
      if (m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0) {
        return {
          role: 'assistant',
          content: m.content || null,
          tool_calls: m.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments || {}),
            },
          })),
        };
      }
      return {
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || '').trim(),
      };
    }),
  ];

  const sendOai = async (includeTools) => {
    const body = {
      model: modelId,
      messages: oaiMessages,
      ...(includeTools && cleanTools.length > 0
        ? {
            tools: cleanTools.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description || '',
                parameters: t.parameters,
              },
            })),
            tool_choice: 'auto',
          }
        : {}),
    };
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    return { resp, data };
  };

  let { resp, data } = await sendOai(cleanTools.length > 0);
  // Graceful fallback for custom/OpenRouter models that reject `tools`
  if (!resp.ok && cleanTools.length > 0 && (resp.status === 400 || resp.status === 422)) {
    ({ resp, data } = await sendOai(false));
  }

  if (!resp.ok) {
    throw new Error(data?.error?.message || `${provider} HTTP ${resp.status}`);
  }

  const msg = data?.choices?.[0]?.message || {};
  const reply = String(msg.content || '').trim();
  const rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
  const toolCalls = rawCalls
    .filter((tc) => tc?.function?.name)
    .map((tc, idx) => ({
      id: tc.id || `call_${Date.now()}_${idx}`,
      name: tc.function.name,
      arguments: safeJsonParse(tc.function.arguments),
    }));

  return {
    reply: reply || (toolCalls.length ? '' : '(No response)'),
    model: modelId,
    ...(toolCalls.length ? { toolCalls } : {}),
  };
}
