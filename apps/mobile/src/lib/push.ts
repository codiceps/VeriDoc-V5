import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { post } from './api';

/** Needs an EAS project id and an installed build. Without them the app works normally, just without notifications. */
export async function daftarPush() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId || Platform.OS === 'web' || !Device.isDevice || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;
  try {
    const N = await import('expo-notifications');
    N.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }) });
    if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Status surat', importance: N.AndroidImportance.DEFAULT });
    if ((await N.requestPermissionsAsync()).status !== 'granted') return;
    await post('/saya/push', { token: (await N.getExpoPushTokenAsync({ projectId })).data });
  } catch (e) {
    console.warn('Push registration failed:', e);
  }
}
