import { describe, expect, it } from 'vitest';
import { EnvironmentManager, Logger } from '../../src/index.js';

describe('Logger with a disabled level', () => {
  it('does not inspect the data object for levels that are not written', () => {
    const lines: string[] = [];
    const logger = new Logger({
      level: 'info',
      destination: { write: (l: string) => lines.push(l) },
    });
    let reads = 0;
    const data = {
      get payload() {
        reads += 1;
        return { password: 'x' };
      },
    };
    logger.debug('hidden', data);
    logger.trace('hidden', data);
    expect(reads).toBe(0);
    expect(lines).toHaveLength(0);
    logger.info('shown', data);
    expect(reads).toBe(1);
    expect(lines[0]).toContain('[REDACTED]');
  });

  it('respects a child logger level of its own', () => {
    const lines: string[] = [];
    const parent = new Logger({
      level: 'trace',
      destination: { write: (l: string) => lines.push(l) },
    });
    const child = parent.child({ scope: 'quiet' }, { level: 'error' });
    let reads = 0;
    child.info('hidden', {
      get value() {
        reads += 1;
        return 1;
      },
    });
    expect(reads).toBe(0);
    expect(lines).toHaveLength(0);
  });
});

describe('EnvironmentManager.name with a blank NODE_ENV', () => {
  it('treats blank as missing and trims surrounding spaces', () => {
    expect(new EnvironmentManager({ NODE_ENV: '' }).name).toBe('development');
    expect(new EnvironmentManager({ NODE_ENV: '   ' }).name).toBe('development');
    expect(new EnvironmentManager({ NODE_ENV: ' staging ' }).name).toBe('staging');
  });
});
