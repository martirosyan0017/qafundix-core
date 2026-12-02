/** An expected problem, such as a bad name or a full folder. Printed without a stack trace. */
export class CliError extends Error {
  override name = 'CliError';
}
