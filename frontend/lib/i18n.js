import { createContext, useContext, useEffect, useState, createElement } from 'react';
import { UI, CATEGORY, SEVERITY, EFFORT, titleBn, stepsBn } from './bn';

const Ctx = createContext({ lang: 'en', setLang: () => {}, t: (s) => s });

export function LangProvider({ children, initial = 'en' }) {
  const [lang, setLangState] = useState(initial);
  useEffect(() => { try { const l = localStorage.getItem('softinza_lang'); if (l === 'bn' || l === 'en') setLangState(l); } catch (e) { /* ignore */ } }, []);
  const setLang = (l) => { setLangState(l); try { localStorage.setItem('softinza_lang', l); } catch (e) { /* ignore */ } };
  const bn = lang === 'bn';
  const value = {
    lang, setLang,
    t: (s) => (bn && UI[s]) || s,                       // interface text
    cat: (c) => (bn && CATEGORY[c]) || c,                // category name
    sev: (s, fallback) => (bn && SEVERITY[s]) || fallback || s,
    effort: (e) => (bn && EFFORT[e]) || e,
    title: (tt) => (bn && titleBn(tt)) || tt,            // issue title
    steps: (tt, english) => (bn && stepsBn(tt)) || english, // fix steps
  };
  return createElement(Ctx.Provider, { value }, children);
}
export const useT = () => useContext(Ctx);
