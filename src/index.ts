import { existsSync, mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Logger } from './logger';
import { analyzeIntent, describeIntent } from './intentAnalyzer';
import { executeWorkflow } from './workflowExecutor';
import { ensureWorkflow, loadWorkflows } from './workflowRepository';

function ensureDir(path: string) {
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true });
  }
}

function loadInput(filePath: string): string {
  if (!existsSync(filePath)) {
    throw new Error(`入力ファイルが見つかりません: ${filePath}`);
  }
  return readFileSync(filePath, 'utf8');
}

async function main() {
  const baseDir = join(__dirname, '..');
  const inputDir = join(baseDir, 'input');
  const yamlDir = join(baseDir, 'yaml');
  const logDir = join(baseDir, 'logs');
  const outputDir = join(baseDir, 'output');
  const inputFileArg = process.argv[2];
  const inputFile = inputFileArg ? join(baseDir, inputFileArg) : join(inputDir, 'request.txt');

  ensureDir(inputDir);
  ensureDir(yamlDir);
  ensureDir(logDir);
  ensureDir(outputDir);

  const logger = new Logger(logDir);

  try {
    logger.info('ワークフローオーケストレーターを開始します。');
    const rawInput = loadInput(inputFile);
    logger.info(`入力ファイルを読み込みました: ${inputFile}`);

    const analysis = await analyzeIntent(rawInput);
    logger.info(
      `推定インテント: ${analysis.intent} (信頼度=${analysis.confidence.toFixed(2)})`,
    );
    logger.info(`判定ソース: ${analysis.source}`);
    if (analysis.matchedKeywords.length > 0) {
      logger.info(`キーワード: ${analysis.matchedKeywords.join(', ')}`);
    }
    if (analysis.reasoning) {
      logger.info(`推論メモ: ${analysis.reasoning}`);
    }

    if (analysis.source === 'rule_fallback') {
      logger.warn('LLMでの解析に失敗したためルールベースにフォールバックしました。');
    }

    logger.info(`インテント説明: ${describeIntent(analysis.intent)}`);

    const workflows = loadWorkflows(yamlDir);
    logger.info(`読み込み済みワークフロー数: ${workflows.length} (${yamlDir})`);

    const selection = ensureWorkflow(yamlDir, analysis.intent, rawInput, workflows);
    if (selection.createdNew) {
      logger.warn(
        `既存ワークフローが見つからなかったため新規作成しました: ${selection.workflow.sourcePath}`,
      );
    } else {
      logger.info(
        `既存ワークフローを選択: ${selection.workflow.name} (${selection.workflow.sourcePath})`,
      );
    }

    const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
    const outputFile = join(outputDir, `result-${timestamp}.md`);

    const summary = await executeWorkflow(selection.workflow, logger, outputFile, rawInput, outputDir);
    logger.info(
      `実行完了: ${summary.workflowName} に対して ${summary.stepsExecuted} ステップを実行`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(message);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
