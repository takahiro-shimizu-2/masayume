import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

export class Logger {
  private logFilePath: string;

  constructor(private readonly logDir: string) {
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }

    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-');
    this.logFilePath = join(logDir, `run-${timestamp}.log`);
    this.writeLine('--- Log start ---');
  }

  info(message: string) {
    this.write('INFO', message);
  }

  warn(message: string) {
    this.write('WARN', message);
  }

  error(message: string) {
    this.write('ERROR', message);
  }

  private write(level: string, message: string) {
    const line = `[${new Date().toISOString()}] [${level}] ${message}`;
    console.log(line);
    this.writeLine(line);
  }

  private writeLine(line: string) {
    appendFileSync(this.logFilePath, line + '\n', { encoding: 'utf8' });
  }
}
