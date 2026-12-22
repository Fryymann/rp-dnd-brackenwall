import { fail, redirect } from '@sveltejs/kit';
import { AuthError } from '#lib/server/auth.js';
import { getCore } from '#lib/server/core.js';
import { COOKIE, cookieOptions, safeNext } from '#lib/server/session.js';

export function load({ locals, url }) {
  return { account: locals.account, next: safeNext(url.searchParams.get('next'), ''), hasDm: getCore().auth.hasDm(), openPlay: !locals.outside };
}

export const actions = {
  default: async ({ request, cookies, getClientAddress, locals, url }) => {
    const form = await request.formData();
    const name = String(form.get('name') ?? '');
    try {
      const { token, account } = getCore().auth.signIn(name, String(form.get('password') ?? ''), getClientAddress());
      cookies.set(COOKIE, token, cookieOptions(locals.outside));
      redirect(303, account.role === 'dm' ? safeNext(url.searchParams.get('next')) : '/play');
    } catch (e) {
      if (e instanceof AuthError) return fail(400, { name, error: e.message });
      throw e;
    }
  },
};
