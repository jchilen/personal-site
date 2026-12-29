/**
 * Keeps password managers' icons out of a text field: 1Password, LastPass, Bitwarden and Dashlane,
 * in that order. The browser's own suggestions are off too
 */
export const notALogin = {
    autoComplete: 'off',
    'data-1p-ignore': true,
    'data-lpignore': 'true',
    'data-bwignore': true,
    'data-form-type': 'other',
} as const
