import { inferIntentWithLLM } from './llmClient';
import { IntentAnalysis } from './types';

interface IntentRule {
  intent: string;
  keywords: string[];
  description: string;
}

const INTENT_RULES: IntentRule[] = [
  {
    intent: 'greeting',
    description: '挨拶や礼儀正しい会話への応答。',
    keywords: ['hello', 'hi', 'thanks', 'thank you', 'よろしく', 'はじめまして', 'greet'],
  },
  {
    intent: 'weather_info',
    description: '天気や予報に関する質問への対応。',
    keywords: ['weather', 'forecast', '雨', '晴れ', '天気'],
  },
  {
    intent: 'task_management',
    description: 'TODO、リマインダー、予定管理のサポート。',
    keywords: ['todo', 'task', 'reminder', 'schedule', '予定', 'タスク'],
  },
  {
    intent: 'translation',
    description: 'テキスト翻訳の実施。',
    keywords: ['translate', 'translation', '訳して', '英訳', '和訳'],
  },
  {
    intent: 'research',
    description: '調査や情報収集の支援。',
    keywords: ['research', '調べて', '探して', '情報', 'analysis'],
  },
  {
    intent: 'general_assistant',
    description: 'その他の一般的なアシスタント用途。',
    keywords: [],
  },
];

function sanitizeIntent(intent: string): string {
  return intent.trim().toLowerCase().replace(/\s+/g, '_');
}

function fallbackIntent(rawInput: string): IntentAnalysis {
  const normalized = rawInput.toLowerCase();

  let bestRule = INTENT_RULES[INTENT_RULES.length - 1];
  let matchedKeywords: string[] = [];
  let confidence = 0.2;

  for (const rule of INTENT_RULES) {
    const matches = rule.keywords.filter((keyword) =>
      normalized.includes(keyword.toLowerCase()),
    );

    if (matches.length > 0 && matches.length >= matchedKeywords.length) {
      bestRule = rule;
      matchedKeywords = matches;
      confidence = Math.min(0.9, 0.3 + matches.length * 0.2);
    }
  }

  return {
    intent: bestRule.intent,
    confidence,
    matchedKeywords,
    source: 'rule_fallback',
    reasoning: 'ルールベースで意図を推定しました。',
  };
}

export async function analyzeIntent(rawInput: string): Promise<IntentAnalysis> {
  const llmResult = await inferIntentWithLLM(rawInput);
  if (!llmResult) {
    throw new Error('LLMでのインテント分析に失敗しました。GEMINI_API_KEYを確認してください。');
  }

  return {
    intent: sanitizeIntent(llmResult.intent),
    confidence: llmResult.confidence ?? 0.7,
    matchedKeywords: llmResult.keywords ?? [],
    source: 'llm',
    reasoning: llmResult.reasoning,
  };
}

export function describeIntent(intent: string): string {
  const rule = INTENT_RULES.find((item) => item.intent === intent);
  return rule ? rule.description : '該当する説明が見つかりません。';
}
