interface LlmIntentPayload {
  intent: string;
  confidence?: number;
  keywords?: string[];
  reasoning?: string;
}

interface GeminiContentPart {
  text?: string;
}

interface GeminiContent {
  parts?: GeminiContentPart[];
}

interface GeminiCandidate {
  content?: GeminiContent;
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
}

function getEnv(key: string): string | undefined {
  const value = process.env[key];
  return value && value.length > 0 ? value : undefined;
}

function normalizeConfidence(raw?: number): number | undefined {
  if (typeof raw !== 'number' || Number.isNaN(raw)) {
    return undefined;
  }
  if (raw < 0) {
    return 0;
  }
  if (raw > 1) {
    return 1;
  }
  return raw;
}

function buildEndpoint(baseUrl: string, apiKey: string): string {
  if (baseUrl.includes('?')) {
    return `${baseUrl}&key=${encodeURIComponent(apiKey)}`;
  }
  return `${baseUrl}?key=${encodeURIComponent(apiKey)}`;
}

function extractTextFromResponse(data: GeminiResponse): string | undefined {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!parts || parts.length === 0) {
    return undefined;
  }
  return parts
    .map((part) => part?.text ?? '')
    .join('')
    .trim();
}

export async function callGemini(prompt: string, systemPrompt?: string): Promise<string | null> {
  const apiKey = getEnv('GEMINI_API_KEY') ?? getEnv('GEMINI_API_TOKEN');
  const model = getEnv('GEMINI_INTENT_MODEL') ?? 'gemini-2.5-flash';
  const baseUrl = getEnv('GEMINI_API_BASE_URL') ?? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  if (!apiKey || typeof fetch !== 'function') {
    return null;
  }

  const payload: any = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
    },
  };

  if (systemPrompt) {
    payload.systemInstruction = {
      role: 'system',
      parts: [{ text: systemPrompt }],
    };
  }

  try {
    const response = await fetch(buildEndpoint(baseUrl, apiKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error('[LLM] API request failed:', response.status);
      return null;
    }

    const data = (await response.json()) as GeminiResponse;
    const content = extractTextFromResponse(data);
    if (!content) {
      console.error('[LLM] No content in response');
      return null;
    }

    return content;
  } catch (error) {
    console.error('[LLM] Fetch error:', error);
    return null;
  }
}

export async function inferIntentWithLLM(rawInput: string): Promise<LlmIntentPayload | null> {
  const apiKey = getEnv('GEMINI_API_KEY') ?? getEnv('GEMINI_API_TOKEN');
  const model = getEnv('GEMINI_INTENT_MODEL') ?? 'gemini-2.5-flash';
  const baseUrl = getEnv('GEMINI_API_BASE_URL') ?? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  if (!apiKey || typeof fetch !== 'function') {
    return null;
  }

  const systemPrompt =
    'あなたはユーザーの要望からインテントを推定する分類器です。必ず JSON で応答してください。フォーマット: {"intent": string, "confidence": number(0-1), "keywords": string[], "reasoning": string}';

  const payload = {
    systemInstruction: {
      role: 'system',
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: rawInput }],
      },
    ],
    generationConfig: {
      temperature: 0,
    },
  };

  try {
    const response = await fetch(buildEndpoint(baseUrl, apiKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error('[LLM] API request failed:', response.status);
      return null;
    }

    const data = (await response.json()) as GeminiResponse;
    const content = extractTextFromResponse(data);
    if (!content) {
      console.error('[LLM] No content in response');
      return null;
    }

    let parsed: LlmIntentPayload | undefined;
    try {
      // Remove markdown code block markers if present
      const cleanContent = content.replace(/^```json\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      parsed = JSON.parse(cleanContent);
    } catch (parseError) {
      console.error('[LLM] JSON parse error:', parseError);
      console.error('[LLM] Content was:', content);
      return null;
    }

    if (!parsed || typeof parsed.intent !== 'string') {
      console.error('[LLM] Invalid parsed structure:', parsed);
      return null;
    }

    return {
      intent: parsed.intent,
      confidence: normalizeConfidence(parsed.confidence),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [],
      reasoning: parsed.reasoning,
    };
  } catch (error) {
    console.error('[LLM] Fetch error:', error);
    return null;
  }
}
