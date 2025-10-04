export interface IntentAnalysis {
  intent: string;
  confidence: number;
  matchedKeywords: string[];
  source: 'llm' | 'rule_fallback';
  reasoning?: string;
}

export interface WorkflowStep {
  type: string;
  content: string;
  note?: string;
}

export interface ToolParameter {
  name: string;
  type: string;
  description: string;
  required?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolParameter[];
}

export interface WorkflowDefinition {
  name: string;
  intent: string;
  description: string;
  agentPrompt: string;
  tools?: ToolDefinition[];
  maxIterations?: number;
  createdFromInput?: string;
  steps: WorkflowStep[];
  sourcePath?: string;
}

export interface WorkflowSelectionResult {
  workflow: WorkflowDefinition;
  createdNew: boolean;
}
