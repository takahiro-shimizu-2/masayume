import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { basename, join } from 'path';
import { WorkflowDefinition, WorkflowSelectionResult, WorkflowStep } from './types';

interface SimpleWorkflowRecord {
  name?: string;
  intent?: string;
  description?: string;
  agentPrompt?: string;
  createdFromInput?: string;
  steps: WorkflowStep[];
}

function ensureYamlDir(yamlDir: string) {
  if (!existsSync(yamlDir)) {
    mkdirSync(yamlDir, { recursive: true });
  }
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseWorkflowYaml(content: string): SimpleWorkflowRecord | null {
  const lines = content.split(/\r?\n/);
  const record: SimpleWorkflowRecord = { steps: [] };
  let inSteps = false;
  let currentStep: WorkflowStep | null = null;

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) {
      continue;
    }

    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();

    if (indent === 0) {
      inSteps = false;
      const [key, rest] = line.split(':', 2);
      if (!key) {
        continue;
      }
      if (key === 'steps') {
        inSteps = true;
        currentStep = null;
        continue;
      }

      const value = rest === undefined ? '' : stripQuotes(rest);
      (record as any)[key] = value;
      continue;
    }

    if (!inSteps) {
      continue;
    }

    if (line.startsWith('-')) {
      currentStep = { type: '', content: '' };
      const remainder = line.slice(1).trim();
      if (remainder.length > 0) {
        const [key, rest] = remainder.split(':', 2);
        if (key) {
          (currentStep as any)[key.trim()] = stripQuotes(rest ?? '');
        }
      }
      record.steps.push(currentStep);
      continue;
    }

    if (currentStep) {
      const [key, rest] = line.split(':', 2);
      if (key) {
        (currentStep as any)[key.trim()] = stripQuotes(rest ?? '');
      }
    }
  }

  return record;
}

function escapeValue(value: string): string {
  if (value === undefined || value === null) {
    return '';
  }
  const trimmed = value.toString();
  if (/[:#\n"'\\]/.test(trimmed) || /^\s|\s$/.test(trimmed)) {
    return '"' + trimmed.replace(/"/g, '\\"') + '"';
  }
  return trimmed;
}

function workflowToYaml(definition: WorkflowDefinition): string {
  const lines: string[] = [];
  lines.push(`name: ${escapeValue(definition.name)}`);
  lines.push(`intent: ${escapeValue(definition.intent)}`);
  lines.push(`description: ${escapeValue(definition.description)}`);
  lines.push(`agentPrompt: ${escapeValue(definition.agentPrompt)}`);
  if (definition.createdFromInput) {
    lines.push(`createdFromInput: ${escapeValue(definition.createdFromInput)}`);
  }
  lines.push('steps:');
  for (const step of definition.steps) {
    lines.push(`  - type: ${escapeValue(step.type)}`);
    lines.push(`    content: ${escapeValue(step.content)}`);
    if (step.note) {
      lines.push(`    note: ${escapeValue(step.note)}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function loadWorkflows(yamlDir: string): WorkflowDefinition[] {
  ensureYamlDir(yamlDir);
  const files = readdirSync(yamlDir).filter((file) => file.endsWith('.yaml'));
  const workflows: WorkflowDefinition[] = [];

  for (const file of files) {
    const filePath = join(yamlDir, file);
    const content = readFileSync(filePath, 'utf8');
    const parsed = parseWorkflowYaml(content);
    if (!parsed) {
      continue;
    }

    const workflow: WorkflowDefinition = {
      name: parsed.name ?? basename(file, '.yaml'),
      intent: parsed.intent ?? 'general_assistant',
      description: parsed.description ?? '',
      agentPrompt: parsed.agentPrompt ?? 'You are a helpful assistant.',
      createdFromInput: parsed.createdFromInput,
      steps: parsed.steps.filter((step) => step.type && step.content),
      sourcePath: filePath,
    };
    workflows.push(workflow);
  }

  return workflows;
}

function sanitizeFileName(intent: string): string {
  const fallback = 'workflow';
  const clean = intent
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || fallback;
}

function summarizeInput(rawInput: string): string {
  const singleLine = rawInput.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= 120) {
    return singleLine;
  }
  return singleLine.slice(0, 117) + '...';
}

function defaultStepsForIntent(intent: string, requestSummary: string): WorkflowStep[] {
  switch (intent) {
    case 'greeting':
      return [
        { type: 'acknowledge', content: 'Greet the user and respond politely.' },
        { type: 'assist', content: 'Offer further assistance tailored to the greeting context.' },
      ];
    case 'weather_info':
      return [
        { type: 'clarify_location', content: 'Confirm the target location for the weather look-up.' },
        { type: 'collect_data', content: 'Gather the latest weather information for the confirmed location.' },
        { type: 'respond', content: 'Summarize weather conditions for the user.' },
      ];
    case 'task_management':
      return [
        { type: 'extract_tasks', content: 'List actionable items mentioned by the user.' },
        { type: 'prioritize', content: 'Prioritize tasks based on urgency or due dates.' },
        { type: 'suggest_schedule', content: 'Propose a schedule or reminder plan.' },
      ];
    case 'translation':
      return [
        { type: 'detect_language', content: 'Identify source and target languages from the request.' },
        { type: 'translate', content: 'Translate the provided text accurately.' },
        { type: 'review', content: 'Review the translation for tone and context.' },
      ];
    case 'research':
      return [
        { type: 'define_scope', content: 'Clarify the specific research question or topic.' },
        { type: 'gather_sources', content: 'Collect information from reliable sources.' },
        { type: 'synthesize', content: 'Summarize findings with citations or references if available.' },
      ];
    default:
      // エージェントが自律的に動作するため、固定ステップは不要
      return [];
  }
}

function generateWorkflowDefinition(intent: string, rawInput: string): WorkflowDefinition {
  const summary = summarizeInput(rawInput);
  const name = `${intent.replace(/_/g, ' ')} workflow`.replace(/\b([a-z])/g, (match) => match.toUpperCase());
  const sentenceCasedIntent = intent.replace(/_/g, ' ');

  return {
    name,
    intent,
    description: `Auto-generated workflow for intent ${sentenceCasedIntent}`,
    agentPrompt: `あなたは自律的なAIエージェントです。ユーザーの要望「${summary}」を理解し、必要なステップを自分で計画し、実際に成果物を作成して完了させる責任があります。`,
    tools: [
      {
        name: 'create_file',
        description: 'ファイルを作成',
        parameters: [
          { name: 'filename', type: 'string', description: 'ファイル名', required: true },
          { name: 'content', type: 'string', description: 'ファイルの内容', required: true },
        ],
      },
      {
        name: 'create_pptx',
        description: 'PowerPointプレゼンテーションを作成',
        parameters: [
          { name: 'filename', type: 'string', description: 'ファイル名（.pptx）', required: true },
          { name: 'slides', type: 'array', description: 'スライドの配列 [{ title, content?, bullets? }]', required: true },
        ],
      },
      {
        name: 'create_project',
        description: 'プロジェクト（複数ファイル）を作成',
        parameters: [
          { name: 'projectName', type: 'string', description: 'プロジェクト名', required: true },
          { name: 'files', type: 'array', description: 'ファイルの配列 [{ path, content }]', required: true },
        ],
      },
    ],
    maxIterations: 15,
    createdFromInput: summary,
    steps: defaultStepsForIntent(intent, summary),
  };
}

export function selectWorkflowForIntent(intent: string, workflows: WorkflowDefinition[]): WorkflowDefinition | undefined {
  return workflows.find((workflow) => workflow.intent === intent);
}

export function ensureWorkflow(
  yamlDir: string,
  intent: string,
  rawInput: string,
  existingWorkflows: WorkflowDefinition[],
): WorkflowSelectionResult {
  const existing = selectWorkflowForIntent(intent, existingWorkflows);
  if (existing) {
    return { workflow: existing, createdNew: false };
  }

  ensureYamlDir(yamlDir);
  const definition = generateWorkflowDefinition(intent, rawInput);

  const baseName = sanitizeFileName(intent);
  let candidate = `${baseName}.yaml`;
  let counter = 1;
  while (existsSync(join(yamlDir, candidate))) {
    candidate = `${baseName}-${counter}.yaml`;
    counter += 1;
  }

  const filePath = join(yamlDir, candidate);
  definition.sourcePath = filePath;
  writeFileSync(filePath, workflowToYaml(definition), 'utf8');

  return { workflow: definition, createdNew: true };
}

export function saveWorkflow(definition: WorkflowDefinition) {
  if (!definition.sourcePath) {
    throw new Error('Cannot save workflow without sourcePath.');
  }
  writeFileSync(definition.sourcePath, workflowToYaml(definition), 'utf8');
}
