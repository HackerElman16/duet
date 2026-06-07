/**
 * Logger. Routes through stderr in TTY mode (so it doesn't pollute stdout that
 * may be piped). Honors DEBUG env / verbose flag.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private level: LogLevel = 'info';
  private stream: 'stdout' | 'stderr' = 'stderr';
  private filePath?: string;
  private buffer: string[] = [];
  private static instance?: Logger;

  static get(): Logger {
    if (!Logger.instance) Logger.instance = new Logger();
    return Logger.instance;
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  setStream(stream: 'stdout' | 'stderr'): void {
    this.stream = stream;
  }

  setFile(path: string): void {
    this.filePath = path;
  }

  private shouldLog(level: LogLevel): boolean {
    return LEVELS[level] >= LEVELS[this.level];
  }

  private format(level: LogLevel, msg: string, ctx?: LogContext): string {
    const ts = new Date().toISOString();
    const ctxStr = ctx && Object.keys(ctx).length > 0 ? ' ' + JSON.stringify(ctx) : '';
    return `${ts} [${level.toUpperCase()}] ${msg}${ctxStr}`;
  }

  private write(formatted: string): void {
    if (this.filePath) {
      try {
        const fs = require('node:fs') as typeof import('node:fs');
        fs.appendFileSync(this.filePath, formatted + '\n');
      } catch {
        // best-effort; never throw from logger
      }
    }
    if (this.stream === 'stderr') {
      process.stderr.write(formatted + '\n');
    } else {
      process.stdout.write(formatted + '\n');
    }
  }

  debug(msg: string, ctx?: LogContext): void {
    if (this.shouldLog('debug')) this.write(this.format('debug', msg, ctx));
  }

  info(msg: string, ctx?: LogContext): void {
    if (this.shouldLog('info')) this.write(this.format('info', msg, ctx));
  }

  warn(msg: string, ctx?: LogContext): void {
    if (this.shouldLog('warn')) this.write(this.format('warn', msg, ctx));
  }

  error(msg: string, ctx?: LogContext): void {
    if (this.shouldLog('error')) this.write(this.format('error', msg, ctx));
  }

  child(_scope: string): Logger {
    return this;
  }
}

export const logger = Logger.get();
export type { Logger };
