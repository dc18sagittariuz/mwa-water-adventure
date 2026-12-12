import { th, type I18nKey } from './th';
import { en } from './en';

let lang: 'th' | 'en' = 'th';
const listeners: (() => void)[] = [];

export function setLanguage(l: 'th' | 'en') {
  lang = l;
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function getLanguage() { return lang; }
export function onLanguageChange(f: () => void) { listeners.push(f); }

export function t(key: I18nKey): string {
  if (lang === 'en') return en[key] ?? th[key];
  return th[key];
}
