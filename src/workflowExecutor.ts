import { writeFileSync } from 'fs';
import { Logger } from './logger';
import { WorkflowDefinition, ToolDefinition } from './types';
import { callGemini } from './llmClient';
import { AgentTools } from './agentTools';

export interface ExecutionSummary {
  workflowName: string;
  stepsExecuted: number;
  outputFile: string;
}

interface StepResult {
  stepNumber: number;
  stepType: string;
  instruction: string;
  agentResponse: string;
}

function buildToolsDescription(tools?: ToolDefinition[]): string {
  if (!tools || tools.length === 0) {
    return '';
  }

  let description = '\n利用可能なツール:\n';
  tools.forEach((tool, index) => {
    description += `${index + 1}. ${tool.name} - ${tool.description}\n`;
    description += '   Parameters: {\n';
    tool.parameters.forEach((param) => {
      const required = param.required ? ' (required)' : '';
      description += `     ${param.name}: ${param.type}${required} - ${param.description}\n`;
    });
    description += '   }\n\n';
  });

  description += `ツールを使用する場合は、以下のJSON形式で記述してください:
\`\`\`tool
{
  "tool": "ツール名",
  "parameters": { ... }
}
\`\`\`\n`;

  return description;
}

export async function executeWorkflow(
  workflow: WorkflowDefinition,
  logger: Logger,
  outputPath: string,
  inputText: string,
  outputDir: string
): Promise<ExecutionSummary> {
  logger.info(`Generating autonomous agent for intent "${workflow.intent}"`);

  const stepResults: StepResult[] = [];
  const tools = new AgentTools(outputDir);
  const MAX_ITERATIONS = workflow.maxIterations || 15;

  const toolsDescription = buildToolsDescription(workflow.tools);

  const systemPrompt = `${workflow.agentPrompt}

${toolsDescription}

各ステップでの応答形式:
1. 思考プロセスを説明
2. 必要ならツールを使用（上記の形式で）
3. 次のアクション、または完了宣言:
   - 続ける場合: "CONTINUE: [次にやること]"
   - 完了した場合: "TASK_COMPLETE: [完了の理由]"
`;

  let context = `# ユーザーの要望\n${inputText}\n\n`;
  let isComplete = false;
  let iteration = 0;

  while (!isComplete && iteration < MAX_ITERATIONS) {
    iteration++;
    logger.info(`Executing iteration ${iteration}`);

    const prompt = `${context}\n現在の状況を確認し、次に何をすべきか判断してください。必要に応じてツールを使用し、タスクが完了したらTASK_COMPLETEを宣言してください。`;

    const agentResponse = await callGemini(prompt, systemPrompt);

    if (!agentResponse) {
      logger.warn(`Agent failed to respond at iteration ${iteration}`);
      break;
    }

    logger.info(`Agent response received (${agentResponse.length} chars)`);

    // ツール呼び出しを検出して実行
    const toolCallMatches = agentResponse.matchAll(/```tool\s*\n([\s\S]*?)\n```/g);
    let finalResponse = agentResponse;

    for (const match of toolCallMatches) {
      try {
        const toolCall = JSON.parse(match[1]);
        logger.info(`Tool call detected: ${toolCall.tool}`);
        const toolResult = await tools.executeTool(toolCall);

        if (toolResult.success) {
          logger.info(`Tool executed successfully: ${toolResult.message}`);
          finalResponse += `\n\n[ツール実行結果: ${toolResult.message}]`;
          if (toolResult.filePath) {
            finalResponse += `\n[生成ファイル: ${toolResult.filePath}]`;
          }
        } else {
          logger.warn(`Tool execution failed: ${toolResult.message}`);
          finalResponse += `\n\n[ツール実行失敗: ${toolResult.message}]`;
        }
      } catch (error) {
        logger.warn(`Failed to parse tool call: ${error}`);
      }
    }

    stepResults.push({
      stepNumber: iteration,
      stepType: 'autonomous',
      instruction: 'Auto-generated step',
      agentResponse: finalResponse,
    });

    context += `\n## ステップ ${iteration}\n${finalResponse}\n`;

    // 完了チェック
    if (finalResponse.includes('TASK_COMPLETE')) {
      logger.info('Agent declared task completion');
      isComplete = true;
    }
  }

  if (iteration >= MAX_ITERATIONS) {
    logger.warn(`Reached maximum iterations (${MAX_ITERATIONS})`);
  }

  const outputLines: string[] = [];
  outputLines.push(`# ワークフロー実行結果`);
  outputLines.push(``);
  outputLines.push(`**ワークフロー名**: ${workflow.name}`);
  outputLines.push(`**インテント**: ${workflow.intent}`);
  outputLines.push(`**入力テキスト**: ${inputText}`);
  outputLines.push(``);
  outputLines.push(`## 実行ステップと結果`);
  outputLines.push(``);

  stepResults.forEach((result) => {
    outputLines.push(`### Step ${result.stepNumber}: ${result.stepType}`);
    outputLines.push(``);
    outputLines.push(`**指示**: ${result.instruction}`);
    outputLines.push(``);
    outputLines.push(`**エージェント応答**:`);
    outputLines.push(``);
    outputLines.push(result.agentResponse);
    outputLines.push(``);
    outputLines.push(`---`);
    outputLines.push(``);
  });

  if (stepResults.length === 0) {
    logger.warn('No iterations were executed.');
    outputLines.push(`*ステップが実行されませんでした*`);
  } else {
    logger.info('Agent execution completed successfully.');
    outputLines.push(`**実行完了**: ${stepResults.length} イテレーションを実行しました。`);
    outputLines.push(`**タスク完了**: ${isComplete ? 'はい' : 'いいえ（最大回数到達）'}`);
  }

  writeFileSync(outputPath, outputLines.join('\n'), 'utf8');
  logger.info(`実行結果を出力しました: ${outputPath}`);

  return {
    workflowName: workflow.name,
    stepsExecuted: stepResults.length,
    outputFile: outputPath,
  };
}
