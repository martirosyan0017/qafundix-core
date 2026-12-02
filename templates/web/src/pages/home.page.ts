import { BasePage } from 'qafundix/web';
import { NavBar } from '../components/nav-bar.component.js';

/** The home page. Locators live here, so a UI change is fixed in one place. */
export class HomePage extends BasePage {
  readonly path = '/';
  readonly heading = this.page.getByRole('heading', { level: 1 });
  readonly getStartedLink = this.page.getByRole('link', { name: 'Get started' });
  readonly navBar = new NavBar(this.page.getByRole('navigation', { name: 'Main' }));

  override async waitUntilReady(): Promise<void> {
    await this.heading.waitFor();
  }

  async openGetStarted(): Promise<void> {
    await this.getStartedLink.click();
  }
}
