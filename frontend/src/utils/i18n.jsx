import { createContext, useContext, useEffect, useState } from 'react';
import en from '../locales/en.json';
import hi from '../locales/hi.json';
import kn from '../locales/kn.json';
import ta from '../locales/ta.json';
import te from '../locales/te.json';

const STORAGE_KEY = 'medease_preferred_language';

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు (Telugu)' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी (Hindi)' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ் (Tamil)' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ (Kannada)' },
];

const DICTIONARIES = { en, te, hi, ta, kn };

const LanguageContext = createContext({
  language: 'en',
  setLanguage: () => {},
  t: (key) => en[key] || key,
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved && DICTIONARIES[saved] ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  const setLanguage = (code) => {
    if (DICTIONARIES[code]) {
      setLanguageState(code);
    }
  };

  const t = (key) => {
    const dict = DICTIONARIES[language] || en;
    return dict[key] || en[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
