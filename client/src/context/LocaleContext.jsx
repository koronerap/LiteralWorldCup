import { createContext, useContext, useState } from 'react';
import en from '../locales/en';
import tr from '../locales/tr';

const locales = { en, tr };

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
    const [locale, setLocale] = useState(() => localStorage.getItem('locale') || 'en');

    const setAndSave = (lang) => {
        localStorage.setItem('locale', lang);
        setLocale(lang);
    };

    const t = locales[locale] || locales.en;

    return (
        <LocaleContext.Provider value={{ locale, setLocale: setAndSave, t }}>
            {children}
        </LocaleContext.Provider>
    );
}

export function useLocale() {
    return useContext(LocaleContext);
}
