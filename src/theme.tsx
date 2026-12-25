import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import type { ThemeMode } from './lib/types';

export type { ThemeMode };

// Same tokens as the desktop app's styles/tokens.css.
const dark = {
  bg: '#0a0d12',
  bar: '#0d1116',
  card: '#12171e',
  card2: '#181e27',
  hover: '#1a212b',
  line: '#1f2731',
  lineStrong: '#2b3542',
  text: '#eceff3',
  text2: '#a4aebb',
  text3: '#7f8a98',
  primary: '#f3f0ea',
  primaryFg: '#0d1116',
  segActive: '#252d39',
  accent: '#3fb07f',
  danger: '#e5604d',
  warn: '#d9a441',
  info: '#5b8fe0',
  accentBg: 'rgba(63,176,127,0.14)',
  dangerBg: 'rgba(229,96,77,0.14)',
  warnBg: 'rgba(217,164,65,0.14)',
  infoBg: 'rgba(91,143,224,0.16)',
  overlay: 'rgba(4,6,9,0.66)',
};

export type Palette = typeof dark;

const light: Palette = {
  bg: '#f5f2ec',
  bar: '#efebe3',
  card: '#fbf9f5',
  card2: '#f3efe7',
  hover: '#ece7dc',
  line: '#e2dccf',
  lineStrong: '#cfc6b4',
  text: '#171a1f',
  text2: '#4f5762',
  text3: '#69717c',
  primary: '#171a1f',
  primaryFg: '#f5f2ec',
  segActive: '#ffffff',
  accent: '#187a52',
  danger: '#c9402f',
  warn: '#946510',
  info: '#2f63b5',
  accentBg: 'rgba(24,122,82,0.11)',
  dangerBg: 'rgba(201,64,47,0.10)',
  warnBg: 'rgba(148,101,16,0.12)',
  infoBg: 'rgba(47,99,181,0.10)',
  overlay: 'rgba(30,26,18,0.42)',
};

export const font = {
  serif: 'Fraunces_600SemiBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: 'IBMPlexMono_500Medium',
};

export const radius = { sm: 8, md: 12, lg: 20 };

type Ctx = { c: Palette; isDark: boolean; mode: ThemeMode; setMode: (m: ThemeMode) => void };
const ThemeCtx = createContext<Ctx>({ c: dark, isDark: true, mode: 'system', setMode: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const isDark = mode === 'system' ? system !== 'light' : mode === 'dark';
  const c = isDark ? dark : light;

  // Cross-fade: lay the old background on top and fade it away when the theme changes.
  const fade = useRef(new Animated.Value(0)).current;
  const prev = useRef(c.bg);
  const [veil, setVeil] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('themeMode')
      .then((v) => {
        if (v === 'dark' || v === 'light' || v === 'system') setModeState(v);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
    if (prev.current === c.bg) return;
    setVeil(prev.current);
    prev.current = c.bg;
    fade.setValue(1);
    Animated.timing(fade, { toValue: 0, duration: 320, useNativeDriver: true }).start(() => setVeil(null));
  }, [c.bg, fade]);

  const value = useMemo<Ctx>(
    () => ({
      c,
      isDark,
      mode,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem('themeMode', m).catch(() => {});
      },
    }),
    [c, isDark, mode],
  );

  return (
    <ThemeCtx.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {children}
        {veil && (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: veil, opacity: fade }]} />
        )}
      </View>
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);
