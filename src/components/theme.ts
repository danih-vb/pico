export type Theme = 'auto' | 'light' | 'dark';
const KEY = 'pico:theme';

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTheme(t: Theme) {
  try {
    if (t === 'auto') {
      localStorage.removeItem(KEY);
      document.documentElement.removeAttribute('data-theme');
    } else {
      localStorage.setItem(KEY, t);
      document.documentElement.setAttribute('data-theme', t);
    }
  } catch {
    /* sem armazenamento: o tema vale só nesta sessão */
  }
}
