// Simulyatsiya va tahlil alohida oqimda — sahifa qotmaydi.
import { createController } from './session.js';

const handle = createController();

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ ok: true, snapshot: handle(data) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
self.postMessage({ ready: true });
