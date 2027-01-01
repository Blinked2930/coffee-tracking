import { isAuthRetryableFetchError } from '@supabase/supabase-js';

/** Anyone can read the users table, so name the columns instead of taking them all. */
export const USER_COLUMNS = 'id, name, username, created_at';

export const NEW_PIN_LENGTH = 6;

export const loginEmail = (username: string) => `${username.toLowerCase()}@kafe.com`;
export const loginPassword = (pin: string) => `${pin}kafe`;

/** True when the session has ended, but not when it just couldn't be refreshed offline. */
export const isSignedOut = ({ data, error }: { data: { session: unknown }; error: unknown }) =>
  !data.session && !isAuthRetryableFetchError(error);

/** Earlier versions saved everyone's PIN on the device. */
export function forgetSavedPins() {
  for (const key of ['kafe_user', 'kafe_users_cache']) {
    const saved = localStorage.getItem(key);
    if (!saved) continue;
    try {
      localStorage.setItem(key, JSON.stringify(JSON.parse(saved), (k, v) => (k === 'pin' ? undefined : v)));
    } catch {
      localStorage.removeItem(key);
    }
  }
}
