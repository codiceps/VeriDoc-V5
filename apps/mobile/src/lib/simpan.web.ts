const KEY = 'veridoc.token';
export const bacaToken = async () => sessionStorage.getItem(KEY);
export const simpanToken = async (t: string | null) => (t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY));
export const bacaTema = async () => localStorage.getItem('veridoc.tema');
export const simpanTema = async (t: string) => localStorage.setItem('veridoc.tema', t);
