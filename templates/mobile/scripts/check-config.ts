// Checks the mobile settings in .env (and config/devices.json) without a device.
// Run it before your first `npm test`; `npm run doctor` also checks the Android/iOS tools.
import { isFrameworkError } from 'qafundix';
import { deviceCapabilities } from 'qafundix/mobile';

try {
  const capabilities = deviceCapabilities();
  console.log('Mobile configuration is valid. Appium will receive these capabilities:');
  console.log(JSON.stringify(capabilities, null, 2));
  console.log('\nNext: start your emulator or simulator, then run `npm test`.');
} catch (error) {
  console.error(isFrameworkError(error) ? error.message : error);
  process.exitCode = 1;
}
