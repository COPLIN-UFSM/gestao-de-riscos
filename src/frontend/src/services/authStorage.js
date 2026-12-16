const TOKEN_KEY = '@SIGR:token';
const USER_KEY = '@SIGR:user';
const REMEMBER_ME_KEY = '@SIGR:rememberMe';

export function getRememberMe() {
  return localStorage.getItem(REMEMBER_ME_KEY) !== 'false';
}

function getActiveStorage() {
  return getRememberMe() ? localStorage : sessionStorage;
}

export function getAuthValue(key) {
  return getActiveStorage().getItem(key);
}

export function setAuthValue(key, value) {
  const activeStorage = getActiveStorage();
  const otherStorage = activeStorage === localStorage ? sessionStorage : localStorage;
  activeStorage.setItem(key, value);
  otherStorage.removeItem(key);
}

export function clearAuthData() {
  [TOKEN_KEY, USER_KEY].forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}

export function updateRememberMe(rememberMe) {
  const keys = [TOKEN_KEY, USER_KEY];
  const values = new Map(
    keys.map((key) => [
      key,
      localStorage.getItem(key) || sessionStorage.getItem(key),
    ])
  );
  const targetStorage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  localStorage.setItem(REMEMBER_ME_KEY, String(rememberMe));
  keys.forEach((key) => {
    const value = values.get(key);
    if (value !== null) {
      targetStorage.setItem(key, value);
    }
    otherStorage.removeItem(key);
  });
}
