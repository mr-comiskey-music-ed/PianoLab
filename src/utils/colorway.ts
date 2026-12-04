/**
 * Colour-ways. The default is Slate & Rust; "lt" is Lane Tech's green and gold (the LT button in the top bar).
 * The choice is a look only (no student data) and is remembered in this browser (`pianolab:v1:colors`).
 * The colours themselves are tokens in index.css (`:root[data-colors='lt']`).
 */
export type Colorway = 'slate' | 'lt';

const KEY = 'pianolab:v1:colors';

export const loadColorway = (): Colorway => {
  try {
    return localStorage.getItem(KEY) === 'lt' ? 'lt' : 'slate';
  } catch {
    return 'slate';
  }
};

/** The logo / favicon for a colour-way. */
export const logoFor = (c: Colorway) => (c === 'lt' ? '/favicon-lt.svg?v=1' : '/favicon.svg?v=6');

export const applyColorway = (c: Colorway, save = true) => {
  const root = document.documentElement;
  if (c === 'lt') root.dataset.colors = 'lt';
  else delete root.dataset.colors;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = logoFor(c);
  if (save) {
    try {
      if (c === 'lt') localStorage.setItem(KEY, 'lt');
      else localStorage.removeItem(KEY);
    } catch {
      /* private window: it just won't be remembered */
    }
  }
};
