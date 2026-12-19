// The login token lives in this browser only. The server stores just a hash of it.
const KEY = "soundbus.token";

export function getToken() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
export function setToken(token) {
  try {
    localStorage.setItem(KEY, token);
  } catch {
    /* private mode: the login will not survive a refresh */
  }
}
export function clearToken() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
