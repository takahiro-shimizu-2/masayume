import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

export interface ToolCallRequest {
  tool: string;
  parameters: Record<string, any>;
}

export interface ToolCallResult {
  success: boolean;
  message: string;
  filePath?: string;
}

/**
 * エージェントが使用できるツール群
 */
export class AgentTools {
  private outputDir: string;

  constructor(outputDir: string) {
    this.outputDir = outputDir;
  }

  /**
   * ツールを実行
   */
  async executeTool(toolCall: ToolCallRequest): Promise<ToolCallResult> {
    switch (toolCall.tool) {
      case 'create_file':
        return this.createFile(toolCall.parameters);
      case 'create_pptx':
        return this.createPptx(toolCall.parameters);
      case 'create_project':
        return this.createProject(toolCall.parameters);
      default:
        return {
          success: false,
          message: `Unknown tool: ${toolCall.tool}`,
        };
    }
  }

  /**
   * ファイルを作成
   */
  private createFile(params: Record<string, any>): ToolCallResult {
    const { filename, content } = params;

    if (!filename || typeof content !== 'string') {
      return {
        success: false,
        message: 'filename and content are required',
      };
    }

    const filePath = join(this.outputDir, filename);
    writeFileSync(filePath, content, 'utf8');

    return {
      success: true,
      message: `File created: ${filename}`,
      filePath,
    };
  }

  /**
   * PowerPointファイルを作成（簡易版：XMLベース）
   */
  private createPptx(params: Record<string, any>): ToolCallResult {
    const { filename, slides } = params;

    if (!filename || !Array.isArray(slides)) {
      return {
        success: false,
        message: 'filename and slides array are required',
      };
    }

    // 簡易的なMarkdown形式で保存（実際のpptxライブラリを使う場合はここを拡張）
    let content = `# PowerPoint: ${filename}\n\n`;
    slides.forEach((slide: any, index: number) => {
      content += `## Slide ${index + 1}: ${slide.title || 'Untitled'}\n\n`;
      if (slide.content) {
        content += `${slide.content}\n\n`;
      }
      if (slide.bullets && Array.isArray(slide.bullets)) {
        slide.bullets.forEach((bullet: string) => {
          content += `- ${bullet}\n`;
        });
        content += '\n';
      }
    });

    const filePath = join(this.outputDir, filename.replace('.pptx', '.md'));
    writeFileSync(filePath, content, 'utf8');

    return {
      success: true,
      message: `Presentation created: ${filename} (saved as markdown format)`,
      filePath,
    };
  }

  /**
   * プロジェクト（複数ファイル）を作成
   */
  private createProject(params: Record<string, any>): ToolCallResult {
    const { projectName, files } = params;

    if (!projectName || !Array.isArray(files)) {
      return {
        success: false,
        message: 'projectName and files array are required',
      };
    }

    const projectDir = join(this.outputDir, projectName);

    if (!existsSync(projectDir)) {
      mkdirSync(projectDir, { recursive: true });
    }

    const createdFiles: string[] = [];

    for (const file of files) {
      if (file.path && file.content) {
        const filePath = join(projectDir, file.path);
        const fileDir = join(filePath, '..');

        if (!existsSync(fileDir)) {
          mkdirSync(fileDir, { recursive: true });
        }

        writeFileSync(filePath, file.content, 'utf8');
        createdFiles.push(file.path);
      }
    }

    return {
      success: true,
      message: `Project created: ${projectName} with ${createdFiles.length} files`,
      filePath: projectDir,
    };
  }
}
