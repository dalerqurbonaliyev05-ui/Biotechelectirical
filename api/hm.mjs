// POST /api/hm — kabinet amallari
import { handleAccount } from './_hm/account.mjs';
import { withDeps } from './_hm/deps.mjs';

export default {
  fetch: (request) => withDeps((deps) => handleAccount(request, deps)),
};
