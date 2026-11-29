export type Language = "ru" | "en";
export type Theme = "system" | "light" | "dark";

export const languageKey = "studplan-language";
export const themeKey = "studplan-theme";

export const themeBootstrap = `try{var theme=localStorage.getItem(${JSON.stringify(themeKey)});if(theme==='light'||theme==='dark')document.documentElement.dataset.theme=theme}catch{}`;
