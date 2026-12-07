// POST /api/ingest
import { handleIngest } from './_hm/ingest.mjs';
import { withDeps } from './_hm/deps.mjs';

export default {
  fetch: (request) => withDeps((deps) => handleIngest(request, deps)),
};
