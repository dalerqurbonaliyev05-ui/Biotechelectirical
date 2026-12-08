// CSV tahlili alohida oqimda — katta faylda sahifa qotmaydi.
import { parseCsv } from '../adapters/csv-replay.js';
import { analyzeReadings } from './csv-analysis.js';

self.onmessage = ({ data }) => {
  try {
    const { readings, errors, assumedTz } = parseCsv(data.text);
    self.postMessage({
      ok: true,
      errorCount: errors.length,
      errors: errors.slice(0, 10),
      assumedTz,
      analysis: analyzeReadings(readings, { registry: data.registry }),
    });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
