import { defineWebConfig } from 'qafundix/web';

// Settings come from .env: BASE_URL, BROWSER, HEADLESS, WORKERS, RETRIES.
// Failed tests keep a screenshot, video and trace; `npm run report` opens the HTML report.
// Pass Playwright options to override anything, e.g. defineWebConfig({ timeout: 60_000 }).
export default defineWebConfig();
