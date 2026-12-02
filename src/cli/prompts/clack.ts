import * as clack from '@clack/prompts';
import type { Prompter, SelectOption } from './prompter.js';

const orUndefined = <T>(value: T | symbol): T | undefined =>
  clack.isCancel(value) ? undefined : (value as T);

/** The interactive prompter: arrow-key menus in a real terminal. */
export const clackPrompter: Prompter = {
  intro: (message) => clack.intro(message),
  outro: (message) => clack.outro(message),
  info: (message) => clack.log.info(message),
  success: (message) => clack.log.success(message),
  warn: (message) => clack.log.warn(message),
  error: (message) => clack.log.error(message),
  note: (message, title) => clack.note(message, title),
  text: async ({ message, initialValue, validate }) =>
    orUndefined<string>(
      await clack.text({
        message,
        ...(initialValue === undefined ? {} : { initialValue }),
        ...(validate ? { validate: (value) => validate(value ?? '') } : {}),
      }),
    ),
  select: async <T extends string>(options: {
    message: string;
    options: SelectOption<T>[];
    initialValue?: T;
  }) =>
    orUndefined<T>(
      await clack.select<T>({
        message: options.message,
        // clack's option type is a conditional type over T; this list matches it at runtime.
        options: options.options as Parameters<typeof clack.select<T>>[0]['options'],
        ...(options.initialValue === undefined ? {} : { initialValue: options.initialValue }),
      }),
    ),
  multiselect: async <T extends string>(options: {
    message: string;
    options: SelectOption<T>[];
    initialValues: T[];
  }) =>
    orUndefined<T[]>(
      await clack.multiselect<T>({
        message: options.message,
        options: options.options as unknown as Parameters<
          typeof clack.multiselect<T>
        >[0]['options'],
        initialValues: options.initialValues,
        required: false,
      }),
    ),
};
