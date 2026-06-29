// lib/modules/safe-logger.ts
// Logs events without leaking secrets or sensitive data

const SECRET_KEYS = [
  'apiKey', 'api_key', 'token', 'secret', 'password', 'private_key',
  'privateKey', 'authorization', 'auth', 'credential', 'GOOGLE_PRIVATE_KEY',
];

function redactSecrets(obj: unknown): unknown {
  if (typeof obj !== 'object' || obj === null) return obj;
  if (Array.isArray(obj)) return obj.map(redactSecrets);

  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    const isSecret = SECRET_KEYS.some(k => key.toLowerCase().includes(k.toLowerCase()));
    result[key] = isSecret ? '[REDACTED]' : redactSecrets(val);
  }
  return result;
}

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogEntry {
  level: LogLevel;
  step: string;
  message: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

function log(level: LogLevel, step: string, message: string, metadata?: Record<string, unknown>) {
  const entry: LogEntry = {
    level,
    step,
    message,
    metadata: metadata ? (redactSecrets(metadata) as Record<string, unknown>) : undefined,
    timestamp: new Date().toISOString(),
  };

  if (process.env.NODE_ENV !== 'production') {
    const prefix = `[${entry.level.toUpperCase()}][${entry.step}]`;
    if (level === 'error') {
      console.error(prefix, message, entry.metadata ?? '');
    } else if (level === 'warn') {
      console.warn(prefix, message, entry.metadata ?? '');
    } else {
      console.log(prefix, message, entry.metadata ?? '');
    }
  }

  return entry;
}

export const safeLogger = {
  info: (step: string, message: string, metadata?: Record<string, unknown>) =>
    log('info', step, message, metadata),
  warn: (step: string, message: string, metadata?: Record<string, unknown>) =>
    log('warn', step, message, metadata),
  error: (step: string, message: string, metadata?: Record<string, unknown>) =>
    log('error', step, message, metadata),
  debug: (step: string, message: string, metadata?: Record<string, unknown>) =>
    log('debug', step, message, metadata),
};
