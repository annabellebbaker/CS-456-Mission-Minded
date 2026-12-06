import { createContext, useContext, type ReactNode } from 'react';
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native';

import { fonts } from '@/theme/fonts';

const AppTextFontContext = createContext<string | null>(null);

export function AppTextFontProvider({ fontFamily, children }: { fontFamily: string; children: ReactNode }) {
  return <AppTextFontContext.Provider value={fontFamily}>{children}</AppTextFontContext.Provider>;
}

export function AppText({ style, ...props }: TextProps) {
  const fontFamily = useContext(AppTextFontContext) ?? fonts.body;
  return <NativeText {...props} style={[{ fontFamily }, style]} />;
}

export function AppTextInput({ style, ...props }: TextInputProps) {
  const fontFamily = useContext(AppTextFontContext) ?? fonts.body;
  return <NativeTextInput {...props} style={[{ fontFamily }, style]} />;
}
