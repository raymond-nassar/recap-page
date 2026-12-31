import { cloudPort } from './cloud.js';
import { setDownloadHandler } from '../js/lib/download.js';
import { createAndroidBackHandler, createAndroidBridge } from './bridge.js';
import { wireMobileUi } from './mobile-ui.js';

const report = document.createElement('p');
report.id = 'android-report';
report.className = 'notice';
report.setAttribute('role', 'status');
report.setAttribute('aria-live', 'polite');
report.hidden = true;
document.querySelector('.wrap').prepend(report);

let handleBack = () => false;
const bridge = createAndroidBridge({
  host: window,
  report(message) {
    report.hidden = false;
    report.textContent = message;
    report.scrollIntoView({ block: 'nearest' });
  },
  handleBack: () => handleBack(),
  cloud: cloudPort,
});

setDownloadHandler(bridge.save);
// Android offers the port once. Start listening before the shared module waits for saved details.
const { arrivalHeading, boot, closeHomeUpdatesPanel } = await import('../js/main.js');
handleBack = createAndroidBackHandler({
  document,
  isNarrow: () => window.matchMedia('(max-width: 880px)').matches,
  closeHomeUpdates: closeHomeUpdatesPanel,
});
// The APK already contains the offline shell. A service worker could retain files from an older APK.
// So no worker ever controls this page, and Preview's offline copy could only say it was unavailable:
// measured at 360 by 800, every curated list's Preview held a disabled "Offline preparation
// unavailable" under Add to library, with a status line above them naming the service worker (#928).
// The package already holds every Reading List, so its Preview offers neither. Preview draws them
// only into these two elements and skips both when they are absent.
for (const id of ['preview-offline', 'preview-offline-status']) document.getElementById(id)?.remove();
boot();
wireMobileUi({ arrivalHeading });
