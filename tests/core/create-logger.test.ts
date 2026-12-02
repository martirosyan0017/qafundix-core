import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger, EnvironmentManager, isFrameworkError, LOG_LEVELS } from '../../src/index.js';

function capture() {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      done();
    },
  });
  return { lines, destination };
}

describe('createLogger', () => {
  it('uses LOG_LEVEL and the given name', () => {
    const { lines, destination } = capture();
    const logger = createLogger('suite', new EnvironmentManager({ LOG_LEVEL: 'warn' }), {
      destination,
    });

    logger.info('hidden');
    logger.warn('shown', { password: 'secret' });

    expect(logger.level).toBe('warn');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ name: 'suite', msg: 'shown', password: '[REDACTED]' });
  });

  it('defaults to info and rejects unknown levels', () => {
    expect(createLogger('x', new EnvironmentManager({})).level).toBe('info');
    try {
      createLogger('x', new EnvironmentManager({ LOG_LEVEL: 'loud' }));
      expect.unreachable();
    } catch (error) {
      expect(isFrameworkError(error, 'INVALID_ENVIRONMENT_VARIABLE')).toBe(true);
    }
  });

  it('lists every Pino level', () => {
    expect(LOG_LEVELS).toEqual(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
  });
});
