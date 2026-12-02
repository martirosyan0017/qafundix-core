export interface SelectOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/**
 * The prompts and messages the CLI uses. The interactive one is backed by @clack/prompts
 * (see clack.ts); tests pass a scripted one. A prompt resolves to `undefined` when the user
 * cancels.
 */
export interface Prompter {
  intro(message: string): void;
  outro(message: string): void;
  info(message: string): void;
  success(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  note(message: string, title: string): void;
  text(options: {
    message: string;
    initialValue?: string;
    validate?: (value: string) => string | undefined;
  }): Promise<string | undefined>;
  select<T extends string>(options: {
    message: string;
    options: SelectOption<T>[];
    initialValue?: T;
  }): Promise<T | undefined>;
  multiselect<T extends string>(options: {
    message: string;
    options: SelectOption<T>[];
    initialValues: T[];
  }): Promise<T[] | undefined>;
}

/** Plain output for CI and pipes: no colours, no interactive prompts. */
export function plainPrompter(write: (line: string) => void): Prompter {
  const fail = (): never => {
    throw new Error('Prompts are not available in non-interactive mode');
  };
  return {
    intro: (message) => write(message),
    outro: (message) => write(message),
    info: (message) => write(message),
    success: (message) => write(`✔ ${message}`),
    warn: (message) => write(`! ${message}`),
    error: (message) => write(`✖ ${message}`),
    note: (message, title) => write(`\n${title}\n${message}\n`),
    text: fail,
    select: fail,
    multiselect: fail,
  };
}
