import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CancelledError, createProject } from './commands/create.js';
import { CliError } from './errors.js';
import {
  PACKAGE_MANAGERS,
  detectPackageManager,
  installDependencies,
  isPackageManager,
  type PackageManager,
} from './install.js';
import { printReport, realSystem, runDoctor, type DoctorSystem } from './commands/doctor.js';
import { runReport } from './commands/report.js';
import { CAPABILITY_IDS, MODULE_IDS } from './modules.js';
import { clackPrompter } from './prompts/clack.js';
import { plainPrompter, type Prompter } from './prompts/prompter.js';

export const HELP = `QAFundix: one QA automation ecosystem, four independent modules.

Usage
  npx qafundix create [project-name] [options]
  npx qafundix doctor [--module <name>]
  npx qafundix report [--open] [--junit <file-or-folder> --module <name>]
  npx qafundix --help
  npx qafundix --version

Options for create
  -m, --module <name>            ${MODULE_IDS.join(', ')}
  -d, --directory <path>         Folder to create (default: ./<project-name>)
  -p, --platform <name>          Mobile only: android (default), ios or both
  -c, --capabilities <list>      Comma-separated: ${CAPABILITY_IDS.join(', ')}
                                 (default: ai,github-actions; "" for none)
      --package-manager <name>   ${PACKAGE_MANAGERS.join(', ')} (default: the one running the CLI)
      --no-install               Create the files only; install dependencies later
  -y, --yes                      No questions: use the options and defaults (also used in CI)

doctor
  Checks this machine and the project in the current folder (Node.js, dependencies, .env,
  browsers, Android/iOS tools, database connection) and prints a fix for each problem.

report
  Shows where the latest QAFundix dashboard is (reports/qafundix/latest/index.html).
      --open                     Open it in the default browser
      --junit <path>             First build it from JUnit XML (a file or a folder), for any
                                 test runner; --module names the module (default: other)

Examples
  npx qafundix create
  npx qafundix create checkout-tests --module web --capabilities ai,github-actions,accessibility
  npx qafundix create app-tests --module mobile --platform both --yes
  npx qafundix doctor
  npx qafundix report --open
`;

export interface RunEnvironment {
  argv: string[];
  cwd: string;
  /** True when both stdin and stdout are terminals. */
  isTTY: boolean;
  env: NodeJS.ProcessEnv;
  write: (text: string) => void;
  writeError: (text: string) => void;
  /** Overrides the interactive prompter, for tests. */
  prompter?: Prompter;
  install?: (directory: string, packageManager: PackageManager) => Promise<void>;
  packageRoot?: string;
  /** Overrides the machine the doctor inspects, for tests. */
  doctorSystem?: DoctorSystem;
  /** Opens a report in the browser; replaced in tests. */
  openFile?: (file: string) => void;
}

/** Finds the folder of QAFundix's own package.json, from `dist/` or from `src/cli/`. */
export function findPackageRoot(start: string): string {
  let folder = start;
  for (;;) {
    const manifest = join(folder, 'package.json');
    if (existsSync(manifest)) {
      const { name } = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string };
      if (name === 'qafundix') return folder;
    }
    const parent = dirname(folder);
    if (parent === folder) throw new Error('Could not find the qafundix package folder');
    folder = parent;
  }
}

/** Runs the CLI and returns the process exit code. */
export async function run(environment: RunEnvironment, startDir: string): Promise<number> {
  const packageRoot = environment.packageRoot ?? findPackageRoot(startDir);
  const { version } = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
    version: string;
  };

  let parsed;
  try {
    parsed = parseArgs({
      args: environment.argv,
      allowPositionals: true,
      allowNegative: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        module: { type: 'string', short: 'm' },
        directory: { type: 'string', short: 'd' },
        platform: { type: 'string', short: 'p' },
        capabilities: { type: 'string', short: 'c' },
        'package-manager': { type: 'string' },
        install: { type: 'boolean', default: true },
        yes: { type: 'boolean', short: 'y' },
        junit: { type: 'string' },
        open: { type: 'boolean' },
      },
    });
  } catch (error) {
    environment.writeError(`${error instanceof Error ? error.message : String(error)}\n\n${HELP}`);
    return 1;
  }
  const { values, positionals } = parsed;

  if (values.version) {
    environment.write(`${version}\n`);
    return 0;
  }
  const [command, name, ...extra] = positionals;
  if (values.help || command === undefined || command === 'help') {
    environment.write(HELP);
    return 0;
  }
  if (command === 'doctor') {
    if (name !== undefined) {
      environment.writeError(`Unexpected arguments: ${[name, ...extra].join(' ')}\n\n${HELP}`);
      return 1;
    }
    const system = environment.doctorSystem ?? realSystem(environment.cwd, environment.env);
    return printReport(await runDoctor(values.module, system), environment.write);
  }
  if (command === 'report') {
    if (name !== undefined) {
      environment.writeError(`Unexpected arguments: ${[name, ...extra].join(' ')}

${HELP}`);
      return 1;
    }
    return runReport({
      junit: values.junit,
      module: values.module,
      open: values.open,
      cwd: environment.cwd,
      env: environment.env,
      write: environment.write,
      writeError: environment.writeError,
      ...(environment.openFile ? { openFile: environment.openFile } : {}),
    });
  }
  if (command !== 'create') {
    environment.writeError(`Unknown command "${command}".\n\n${HELP}`);
    return 1;
  }
  if (extra.length) {
    environment.writeError(`Unexpected arguments: ${extra.join(' ')}\n\n${HELP}`);
    return 1;
  }

  const ci = Boolean(environment.env.CI) && environment.env.CI !== 'false';
  const interactive = environment.isTTY && !values.yes && !ci;
  const prompter =
    environment.prompter ?? (interactive ? clackPrompter : plainPrompter(environment.write));

  const managerFlag = values['package-manager'];
  if (managerFlag !== undefined && !isPackageManager(managerFlag)) {
    prompter.error(`Unknown package manager "${managerFlag}". Use ${PACKAGE_MANAGERS.join(', ')}.`);
    return 1;
  }
  const packageManager = managerFlag ?? detectPackageManager(environment.env.npm_config_user_agent);

  try {
    await createProject(
      {
        install: values.install,
        packageManager,
        ...(name === undefined ? {} : { name }),
        ...(values.module === undefined ? {} : { module: values.module }),
        ...(values.directory === undefined ? {} : { directory: values.directory }),
        ...(values.platform === undefined ? {} : { platform: values.platform }),
        ...(values.capabilities === undefined ? {} : { capabilities: values.capabilities }),
      },
      {
        prompter,
        interactive,
        cwd: environment.cwd,
        templatesDir: join(packageRoot, 'templates'),
        // QAFUNDIX_PACKAGE_SPEC lets maintainers test generated projects against a local build.
        qafundixSpec: environment.env.QAFUNDIX_PACKAGE_SPEC?.trim() || `^${version}`,
        qafundixVersion: version,
        install: environment.install ?? installDependencies,
      },
    );
    return 0;
  } catch (error) {
    if (error instanceof CancelledError) {
      prompter.warn('Cancelled. Nothing was created.');
      return 130;
    }
    if (error instanceof CliError) {
      prompter.error(error.message);
      return 1;
    }
    prompter.error(
      `Unexpected error: ${error instanceof Error ? error.message : String(error)}\n` +
        'Please report it at https://github.com/martirosyan0017/qafundix-core/issues',
    );
    return 1;
  }
}
