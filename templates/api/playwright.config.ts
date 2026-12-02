import { defineApiConfig } from 'qafundix/api';

// Settings come from .env: API_BASE_URL, API_TOKEN, WORKERS, RETRIES. No browser is used.
// `npm run report` opens the HTML report.
export default defineApiConfig();
