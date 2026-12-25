import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { T } from './kit';

export function Logo({ size = 34 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <T w="serif" size={size * 0.55} color={c.primaryFg}>L</T>
    </View>
  );
}
