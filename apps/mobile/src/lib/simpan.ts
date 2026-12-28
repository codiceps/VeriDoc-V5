import * as SecureStore from 'expo-secure-store';

const KEY = 'veridoc.token';
export const bacaToken = () => SecureStore.getItemAsync(KEY);
export const simpanToken = (t: string | null) => (t ? SecureStore.setItemAsync(KEY, t) : SecureStore.deleteItemAsync(KEY));
export const bacaTema = () => SecureStore.getItemAsync('veridoc.tema');
export const simpanTema = (t: string) => SecureStore.setItemAsync('veridoc.tema', t);
