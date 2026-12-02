import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_OUTPUT_DIR } from '../../report/context.js';
import { writeJUnitDashboard } from '../../report/junit.js';
import { displayPath } from '../../report/save.js';
import type { ReportModule } from '../../report/types.js';

const REPORT_MODULES: readonly ReportModule[] = ['web', 'api', 'mobile', 'database', 'other'];

export interface ReportCommand {
  junit?: string | undefined;
  module?: string | undefined;
  open?: boolean | undefined;
  cwd: string;
  env: NodeJS.ProcessEnv;
  write: (text: string) => void;
  writeError: (text: string) => void;
  /** Opens a file in the default browser; replaced in tests. */
  openFile?: (file: string) => void;
}

/** Opens a file with the operating system's default app, without waiting for it. */
export function openInBrowser(file: string, platform: NodeJS.Platform = process.platform): void {
  const [command, args] =
    platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', file]]
      : platform === 'darwin'
        ? ['open', [file]]
        : ['xdg-open', [file]];
  const child = spawn(command, args as string[], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  // No browser opener (a server or a minimal container): the path is already printed, so the
  // CLI carries on instead of crashing.
  child.on('error', () => undefined);
  child.unref();
}

/**
 * `qafundix report`: shows (and with --open, opens) the latest dashboard. With --junit it first
 * builds the dashboard from JUnit XML, for runners without a QAFundix adapter.
 */
export function runReport(command: ReportCommand): number {
  const { cwd, env, write, writeError } = command;
  let file: string;
  if (command.junit !== undefined) {
    const module = (command.module ?? 'other') as ReportModule;
    if (!REPORT_MODULES.includes(module)) {
      writeError(`Unknown module "${command.module}". Use ${REPORT_MODULES.join(', ')}.\n`);
      return 1;
    }
    const saved = writeJUnitDashboard({ junit: command.junit, module, cwd, env, argv: [] });
    if (!saved) {
      writeError(`No JUnit XML found at ${command.junit}. Run the tests first.\n`);
      return 1;
    }
    file = saved.latestHtml;
  } else {
    const outputDir = env.QAFUNDIX_REPORT_DIR?.trim() || DEFAULT_OUTPUT_DIR;
    file = join(resolve(cwd, outputDir), 'latest', 'index.html');
    if (!existsSync(file)) {
      writeError(
        `No dashboard yet (${displayPath(file, cwd)}). Run the tests first, e.g. npm test.\n`,
      );
      return 1;
    }
  }
  write(`QAFundix dashboard: ${displayPath(file, cwd)}\n`);
  if (command.open) (command.openFile ?? openInBrowser)(file);
  return 0;
}
