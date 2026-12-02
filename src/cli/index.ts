#!/usr/bin/env node
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './run.js';

process.exitCode = await run(
  {
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    env: process.env,
    write: (text) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`),
    writeError: (text) => process.stderr.write(text.endsWith('\n') ? text : `${text}\n`),
  },
  dirname(fileURLToPath(import.meta.url)),
);
