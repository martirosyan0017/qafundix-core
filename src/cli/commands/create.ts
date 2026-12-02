import { relative, resolve } from 'node:path';
import { CliError } from '../errors.js';
import {
  generateProject,
  validateDestination,
  validateProjectName,
} from '../generators/project.js';
import type { PackageManager } from '../install.js';
import {
  CAPABILITIES,
  CAPABILITY_IDS,
  MODULE_IDS,
  MODULES,
  capabilitiesFor,
  defaultCapabilities,
  isCapabilityId,
  isMobilePlatform,
  isModuleId,
  type CapabilityId,
  type MobilePlatformChoice,
  type ModuleId,
} from '../modules.js';
import type { Prompter } from '../prompts/prompter.js';

export interface CreateOptions {
  name?: string;
  module?: string;
  directory?: string;
  platform?: string;
  /** Comma-separated capability ids; an empty string means none. */
  capabilities?: string;
  install: boolean;
  packageManager: PackageManager;
}

export interface CreateContext {
  prompter: Prompter;
  /** False in CI, in pipes and with --yes: missing answers use defaults or fail. */
  interactive: boolean;
  cwd: string;
  templatesDir: string;
  qafundixSpec: string;
  qafundixVersion: string;
  install: (directory: string, packageManager: PackageManager) => Promise<void>;
}

/** Thrown when the user cancels a prompt (Ctrl+C or Esc). */
export class CancelledError extends Error {}

const answered = <T>(value: T | undefined): T => {
  if (value === undefined) throw new CancelledError('Cancelled');
  return value;
};

/** `qafundix create [name]`: asks what is missing, generates the project and installs it. */
export async function createProject(options: CreateOptions, context: CreateContext): Promise<void> {
  const { prompter, interactive } = context;
  prompter.intro('Welcome to QAFundix!');

  const moduleId = await chooseModule(options.module, context);
  const platform =
    moduleId === 'mobile' ? await choosePlatform(options.platform, context) : undefined;
  const capabilities = await chooseCapabilities(moduleId, options.capabilities, context);

  let name = options.name;
  if (name !== undefined) {
    const problem = validateProjectName(name);
    if (problem) throw new CliError(`Invalid project name "${name}": ${problem}`);
  } else if (interactive) {
    name = answered(
      await prompter.text({
        message: 'Project name',
        initialValue: `my-${moduleId}-tests`,
        validate: validateProjectName,
      }),
    );
  } else {
    name = `my-${moduleId}-tests`;
  }

  let directory = options.directory;
  if (directory === undefined && interactive) {
    directory = answered(
      await prompter.text({
        message: 'Where should the project be created?',
        initialValue: `./${name}`,
        validate: (value) => validateDestination(resolveIn(context.cwd, value)),
      }),
    );
  }
  const target = resolveIn(context.cwd, directory ?? name);
  const problem = validateDestination(target);
  if (problem) throw new CliError(problem);

  generateProject({
    module: moduleId,
    projectName: name,
    directory: target,
    templatesDir: context.templatesDir,
    qafundixSpec: context.qafundixSpec,
    qafundixVersion: context.qafundixVersion,
    capabilities,
    ...(platform ? { platform } : {}),
  });
  prompter.success(`Created ${MODULES[moduleId].title} project in ${target}`);

  let installed = false;
  if (options.install) {
    prompter.info(
      `Installing dependencies with ${options.packageManager}. This can take a minute.`,
    );
    try {
      await context.install(target, options.packageManager);
      installed = true;
      prompter.success('Dependencies installed');
    } catch (error) {
      prompter.warn(
        `Installing dependencies failed: ${error instanceof Error ? error.message : String(error)}. ` +
          `The project files are in place; run "${options.packageManager} install" in the project folder.`,
      );
    }
  }

  const folder = relative(context.cwd, target) || '.';
  const run = (command: string) =>
    options.packageManager === 'npm'
      ? command
      : command.replace(/^npm (run )?/, `${options.packageManager} `);
  const steps = [
    `cd ${folder.includes(' ') ? `"${folder}"` : folder}`,
    ...(installed ? [] : [`${options.packageManager} install`]),
    ...MODULES[moduleId].nextSteps.map(run),
  ];
  prompter.note(steps.join('\n'), 'Next steps');
  const needs = MODULES[moduleId].needs;
  if (needs) prompter.warn(`Before running the tests: ${needs}`);
  prompter.outro('Happy testing! The README in your project explains everything else.');
  if (options.install && !installed) throw new CliError('Dependencies were not installed.');
}

async function chooseModule(value: string | undefined, context: CreateContext): Promise<ModuleId> {
  if (value !== undefined) {
    if (isModuleId(value)) return value;
    throw new CliError(`Unknown module "${value}". Use one of: ${MODULE_IDS.join(', ')}.`);
  }
  if (!context.interactive)
    throw new CliError(`Choose a module with --module (${MODULE_IDS.join(', ')}).`);
  return answered(
    await context.prompter.select<ModuleId>({
      message: 'What type of automation project would you like to create?',
      options: MODULE_IDS.map((id) => ({
        value: id,
        label: MODULES[id].title,
        hint: MODULES[id].hint,
      })),
    }),
  );
}

async function choosePlatform(
  value: string | undefined,
  context: CreateContext,
): Promise<MobilePlatformChoice> {
  if (value !== undefined) {
    if (isMobilePlatform(value)) return value;
    throw new CliError(`Unknown platform "${value}". Use android, ios or both.`);
  }
  if (!context.interactive) return 'android';
  return answered(
    await context.prompter.select<MobilePlatformChoice>({
      message: 'Which platforms will you test?',
      options: [
        {
          value: 'android',
          label: 'Android',
          hint: 'UiAutomator2 driver; works on Windows, macOS, Linux',
        },
        { value: 'ios', label: 'iOS', hint: 'XCUITest driver; needs a Mac with Xcode' },
        { value: 'both', label: 'Android and iOS' },
      ],
      initialValue: 'android',
    }),
  );
}

async function chooseCapabilities(
  moduleId: ModuleId,
  value: string | undefined,
  context: CreateContext,
): Promise<CapabilityId[]> {
  const available = capabilitiesFor(moduleId);
  if (value !== undefined) {
    const requested = [
      ...new Set(
        value
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    ];
    const unknown = requested.filter((id) => !isCapabilityId(id));
    if (unknown.length)
      throw new CliError(
        `Unknown capability "${unknown.join('", "')}". Use any of: ${CAPABILITY_IDS.join(', ')}.`,
      );
    const unsupported = requested.filter((id) => !available.includes(id as CapabilityId));
    if (unsupported.length)
      throw new CliError(
        `${unsupported.join(', ')} not available for ${moduleId} projects. Available: ${available.join(', ')}.`,
      );
    return requested as CapabilityId[];
  }
  if (!context.interactive) return defaultCapabilities(moduleId);
  return answered(
    await context.prompter.multiselect<CapabilityId>({
      message: 'Add capabilities? (space to toggle; only what you pick is installed)',
      options: available.map((id) => ({
        value: id,
        label: CAPABILITIES[id].title,
        hint: CAPABILITIES[id].hint,
      })),
      initialValues: defaultCapabilities(moduleId),
    }),
  );
}

const resolveIn = (cwd: string, path: string): string => resolve(cwd, path.trim());
