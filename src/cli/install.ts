import { spawn } from 'node:child_process';

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

export const isPackageManager = (value: string): value is PackageManager =>
  (PACKAGE_MANAGERS as readonly string[]).includes(value);

/** The package manager that started the CLI (`npx`, `pnpm dlx`, `yarn dlx`, `bunx`). */
export function detectPackageManager(
  userAgent = process.env.npm_config_user_agent,
): PackageManager {
  const name = userAgent?.split('/')[0] ?? '';
  return isPackageManager(name) ? name : 'npm';
}

/** Runs `<packageManager> install` in `directory`, showing its output. */
export function installDependencies(
  directory: string,
  packageManager: PackageManager,
): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    // The command comes from a fixed list and the folder is passed as cwd, never in the command
    // text, so using a shell (needed for npm.cmd on Windows) cannot inject anything.
    const child = spawn(`${packageManager} install`, {
      cwd: directory,
      stdio: 'inherit',
      shell: true,
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0
        ? resolvePromise()
        : reject(new Error(`${packageManager} install exited with code ${String(code)}`)),
    );
  });
}
