// Supabase REST (baza funksiyalari) va Auth. Kutubxonasiz: saytda package.json yo'q.
// Bu kalit RLS'ni chetlab o'tadi — faqat serverda, brauzerga HECH QACHON berilmaydi.

export function createSupabase({ url, key, fetch: send = fetch }) {
  // Yangi "sb_secret_" kalitlari JWT emas: faqat apikey sarlavhasida yuboriladi.
  const keyHeaders = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

  async function call(path, { method = 'POST', body, headers } = {}) {
    const response = await send(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...keyHeaders, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch { /* JSON bo'lmagan javob */ }
    return { ok: response.ok, status: response.status, data };
  }

  const fail = (what, { status, data }) => {
    // Baza xabarida shaxsiy ma'lumot bo'lishi mumkin — faqat kodini yozamiz.
    throw new Error(`${what}: ${status} ${data?.code ?? data?.error_code ?? ''}`);
  };

  return {
    db: {
      async rpc(name, args) {
        const result = await call(`/rest/v1/rpc/${name}`, { body: args });
        if (!result.ok) fail(`rpc ${name}`, result);
        return result.data;
      },
    },
    auth: {
      /** @returns {Promise<string|null>} foydalanuvchi id; login band bo'lsa null */
      async createUser(email, password) {
        const result = await call('/auth/v1/admin/users', { body: { email, password, email_confirm: true } });
        if (result.ok) return result.data.id;
        if (result.status === 422) return null;
        return fail('createUser', result);
      },
      async signIn(email, password) {
        const result = await call('/auth/v1/token?grant_type=password', { body: { email, password } });
        if (result.ok) return { token: result.data.access_token, expiresIn: result.data.expires_in, userId: result.data.user.id };
        if (result.status === 400 || result.status === 401) return null;
        return fail('signIn', result);
      },
      async getUserId(token) {
        const result = await call('/auth/v1/user', { method: 'GET', headers: { Authorization: `Bearer ${token}` } });
        return result.ok ? result.data.id : null;
      },
      async deleteUser(id) {
        const result = await call(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
        if (!result.ok) fail('deleteUser', result);
      },
    },
  };
}
