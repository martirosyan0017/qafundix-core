import { BasePage } from 'qafundix/web';

/** The first page of the documentation. */
export class DocsPage extends BasePage {
  readonly path = '/docs/intro';
  readonly heading = this.page.getByRole('heading', { level: 1 });

  override async waitUntilReady(): Promise<void> {
    await this.heading.waitFor();
  }
}
