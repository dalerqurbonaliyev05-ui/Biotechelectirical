// O'qishlarni /api/ingest ga yuborish. Qayta yuborish xavfsiz: server takrorni qo'shmaydi.
const MAX_BATCH = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {AsyncIterable<object[]>|Iterable<object[]>} batches  SourceAdapter.batches()
 * @param {object} options
 * @param {string} options.url    .../api/ingest
 * @param {string} options.apiKey kabinetda berilgan kalit (hech qayerga yozib qo'yilmaydi)
 * @returns {Promise<{sent:number, inserted:number, duplicates:number, rejected:{index:number, reason:string}[]}>}
 *   rejected[].index — barcha yuborilganlar ichidagi tartib raqami.
 * @throws kalit noto'g'ri yoki server qayta urinishlardan keyin ham javob bermasa
 */
export async function pushReadings(batches, { url, apiKey, fetch: send = fetch, sleep = wait, retries = 5, onProgress } = {}) {
  const total = { sent: 0, inserted: 0, duplicates: 0, rejected: [] };

  async function post(batch) {
    for (let attempt = 0; ; attempt++) {
      let status = 0;
      let body = null;
      try {
        const response = await send(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(batch),
        });
        status = response.status;
        body = await response.json().catch(() => null);
      } catch { /* tarmoq xatosi: qayta urinamiz */ }
      // 422 — portsiyadagi hamma o'qish yaroqsiz: sabablari javobda.
      if ((status === 200 || status === 422) && body) return body;
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || attempt >= retries) {
        throw new Error(`Yuborilmadi (${status || 'tarmoq xatosi'}): ${body?.error ?? 'server javob bermadi'}`);
      }
      // 429: server cheklovi bir daqiqalik.
      await sleep(status === 429 ? 61000 : 1000 * 2 ** attempt);
    }
  }

  for await (const part of batches) {
    for (let i = 0; i < part.length; i += MAX_BATCH) {
      const batch = part.slice(i, i + MAX_BATCH);
      const body = await post(batch);
      total.inserted += body.inserted ?? 0;
      total.duplicates += body.duplicates ?? 0;
      for (const item of body.rejected ?? []) total.rejected.push({ index: total.sent + item.index, reason: item.reason });
      total.sent += batch.length;
      onProgress?.(total);
    }
  }
  return total;
}
