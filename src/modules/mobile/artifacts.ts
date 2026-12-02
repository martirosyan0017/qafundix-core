import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** The two WebdriverIO browser methods this helper needs; any `browser` object fits. */
interface ArtifactSource {
  saveScreenshot(filepath: string): Promise<unknown>;
  getPageSource(): Promise<string>;
}

export interface FailureArtifacts {
  screenshot: string;
  pageSource: string;
}

/**
 * Saves a screenshot and the screen's XML source, for example from WebdriverIO's `afterTest`
 * hook when a test fails. File names are made safe for Windows, macOS and Linux.
 */
export async function saveFailureArtifacts(
  driver: ArtifactSource,
  testName: string,
  directory = 'reports/failures',
): Promise<FailureArtifacts> {
  const folder = resolve(directory);
  await mkdir(folder, { recursive: true });
  const safeName =
    testName
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'test';
  const base = join(folder, `${safeName}-${Date.now()}`);
  const files = { screenshot: `${base}.png`, pageSource: `${base}.xml` };
  await driver.saveScreenshot(files.screenshot);
  await writeFile(files.pageSource, await driver.getPageSource());
  return files;
}
