const VIEWER_MODULE = 'https://esm.sh/@micropasts/iiif-viewer@latest?bundle';
const origin = location.origin;
let viewer;
let theme = 'light';
let latestSelection;
let processing = false;

function sendStatus(message) {
  parent.postMessage({ type: 'status', message }, origin);
}

async function createViewer() {
  const { IIIFViewer } = await import(VIEWER_MODULE);
  return new IIIFViewer(document.getElementById('viewer'), {
    theme,
    height: '600px',
    showUrlInput: false,
    summaryCollapseLength: 300,
  });
}

async function processSelections() {
  if (processing) return;
  processing = true;
  try {
    while (latestSelection) {
      const url = latestSelection;
      latestSelection = null;
      sendStatus('Loading viewer…');
      try {
        if (!viewer) viewer = await createViewer();
        if (latestSelection) continue;
        viewer.setTheme(theme);
        await viewer.loadManifest(url);
        if (!latestSelection) sendStatus('Select another card to change the manifest. Any loading errors are shown in the viewer.');
      } catch (error) {
        console.error('Unable to open the IIIF viewer:', error);
        if (!latestSelection) sendStatus('Unable to load the viewer. Check your connection and select Inspect to retry.');
      }
    }
  } finally {
    processing = false;
  }
}

window.addEventListener('message', (event) => {
  if (event.origin !== origin || event.source !== parent) return;
  if (event.data?.type === 'theme' && (event.data.theme === 'light' || event.data.theme === 'dark')) {
    theme = event.data.theme;
    viewer?.setTheme(theme);
  } else if (event.data?.type === 'manifest' && typeof event.data.url === 'string' && event.data.url.trim()) {
    latestSelection = event.data.url;
    void processSelections();
  }
});

parent.postMessage({ type: 'ready' }, origin);
