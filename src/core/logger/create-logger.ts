import { EnvironmentManager } from '../environment/environment.js';
import { LOG_LEVELS, type LogLevel } from '../types/common.types.js';
import { Logger, type LoggerConstructorOptions } from './logger.js';

/**
 * Creates a `Logger` whose level comes from the `LOG_LEVEL` environment variable (default `info`).
 * This is how the QAFundix modules and starter projects create their loggers.
 */
export function createLogger(
  name: string,
  env: EnvironmentManager = new EnvironmentManager(),
  options: Omit<LoggerConstructorOptions, 'name' | 'level'> = {},
): Logger {
  const level: LogLevel = env.oneOf('LOG_LEVEL', LOG_LEVELS, 'info');
  return new Logger({ ...options, name, level });
}
