import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentType } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

export type IkonProps = {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<TextStyle>;
};

export type LucideIcon = ComponentType<IkonProps>;

const buat = (name: keyof typeof Ionicons.glyphMap): LucideIcon =>
  ({ size = 20, color, style }) => <Ionicons name={name} size={size} color={color} style={style} />;

export const Check = buat('checkmark');
export const Eye = buat('eye-outline');
export const EyeOff = buat('eye-off-outline');
export const Moon = buat('moon-outline');
export const Search = buat('search-outline');
export const Sun = buat('sunny-outline');
export const TriangleAlert = buat('warning-outline');
export const X = buat('close');
export const ScanLine = buat('qr-code-outline');
export const KeyRound = buat('key-outline');
export const LogOut = buat('log-out-outline');
export const ArrowUpDown = buat('swap-vertical-outline');
export const ChevronRight = buat('chevron-forward');
export const GraduationCap = buat('school-outline');
export const School = buat('business-outline');
export const Bell = buat('notifications-outline');
export const House = buat('home-outline');
export const User = buat('person-outline');
export const Paperclip = buat('attach-outline');
export const FileText = buat('document-text-outline');
export const Share2 = buat('share-social-outline');
export const ShieldCheck = buat('shield-checkmark-outline');
