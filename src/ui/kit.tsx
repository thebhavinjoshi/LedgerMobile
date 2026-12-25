import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays, Plus, X, type LucideIcon } from 'lucide-react-native';
import { font, radius, useTheme } from '../theme';
import { formatDate } from '../format';
import { parseISO, toISO } from '../lib/dates';

export const ease = Easing.bezier(0.2, 0.7, 0.2, 1);

type TProps = TextProps & { size?: number; w?: keyof typeof font; color?: string; style?: StyleProp<TextStyle> };
export function T({ size = 14, w = 'regular', color, style, ...p }: TProps) {
  const { c } = useTheme();
  return <Text {...p} style={[{ fontFamily: font[w], fontSize: size, color: color ?? c.text }, style]} />;
}

/** Fades and slides content in; `i` staggers siblings. */
export function Appear({ i = 0, children, style }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay: Math.min(i, 8) * 55, easing: ease, useNativeDriver: true }).start();
  }, [v, i]);
  return (
    <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** Pressable that shrinks slightly under the finger. */
export function Press({
  children, onPress, onLongPress, disabled, style, scale = 0.97, label,
}: {
  children: React.ReactNode; onPress?: () => void; onLongPress?: () => void; disabled?: boolean;
  style?: StyleProp<ViewStyle>; scale?: number; label?: string;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n: number) => Animated.spring(v, { toValue: n, speed: 40, bounciness: 4, useNativeDriver: true }).start();
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  // Layout props must sit on the outer Pressable, or flex rows collapse.
  const { flex, width, alignSelf, position, right, bottom, ...inner } = flat;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      style={{ flex, width, alignSelf, position, right, bottom }}
    >
      <Animated.View style={[inner, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Card({
  title, action, onAction, children, i = 0, style,
}: {
  title?: string; action?: string; onAction?: () => void; children: React.ReactNode; i?: number; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <Appear i={i}>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }, style]}>
        {title && (
          <View style={styles.cardHead}>
            <T w="serif" size={19} style={{ flex: 1 }}>{title}</T>
            {action && (
              <Pressable onPress={onAction} hitSlop={10}>
                <T w="semi" color={c.accent}>{action} →</T>
              </Pressable>
            )}
          </View>
        )}
        {children}
      </View>
    </Appear>
  );
}

export function PageHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  const { c } = useTheme();
  return (
    <Appear style={{ marginBottom: 18 }}>
      <T w="bold" size={11} color={c.text2} style={{ letterSpacing: 1.2, textTransform: 'uppercase' }}>{eyebrow}</T>
      <T w="serif" size={32} style={{ marginTop: 4 }}>{title}</T>
      {subtitle ? <T color={c.text2} style={{ marginTop: 4 }}>{subtitle}</T> : null}
    </Appear>
  );
}

/** Standard scrolling page with pull-to-refresh. */
export function Page({ children, refreshing, onRefresh }: { children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const { c } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.card} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({
  label, onPress, icon: Icon, variant = 'primary', loading, disabled, small, style,
}: {
  label: string; onPress: () => void; icon?: LucideIcon; variant?: Variant; loading?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const fg = variant === 'primary' ? c.primaryFg : variant === 'danger' ? c.danger : c.text;
  const bg = variant === 'primary' ? c.primary : variant === 'secondary' ? c.card2 : 'transparent';
  const border = variant === 'primary' ? c.primary : variant === 'danger' ? c.danger : variant === 'ghost' ? 'transparent' : c.lineStrong;
  return (
    <Press
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.btn, small && { minHeight: 34, paddingHorizontal: 14 }, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : 1 }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={16} color={fg} /> : null}
      <T w="semi" color={fg} size={small ? 13 : 14}>{label}</T>
    </Press>
  );
}

export function Chips<V extends string>({
  options, value, onChange, scroll,
}: {
  options: readonly (V | { value: V; label: string })[]; value: V; onChange: (v: V) => void; scroll?: boolean;
}) {
  const { c } = useTheme();
  const items = options.map((o) => {
    const opt = typeof o === 'string' ? { value: o, label: o } : o;
    const on = opt.value === value;
    return (
      <Press key={opt.value} onPress={() => onChange(opt.value)} scale={0.93} style={[styles.chip, { borderColor: on ? c.primary : c.lineStrong, backgroundColor: on ? c.primary : 'transparent' }]}>
        <T w="medium" size={13} color={on ? c.primaryFg : c.text}>{opt.label}</T>
      </Press>
    );
  });
  return scroll ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
      {items}
    </ScrollView>
  ) : (
    <View style={styles.chips}>{items}</View>
  );
}

/** Segmented control whose highlight slides between options. */
export function Segmented<V extends string>({ options, value, onChange }: { options: { value: V; label: string; icon?: LucideIcon }[]; value: V; onChange: (v: V) => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: index, speed: 18, bounciness: 5, useNativeDriver: true }).start();
  }, [index, x]);
  const each = w / options.length;
  return (
    <View style={[styles.seg, { backgroundColor: c.card2, borderColor: c.line }]}>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Animated.View style={[styles.segThumb, { width: each, backgroundColor: c.segActive, transform: [{ translateX: Animated.multiply(x, each) }] }]} />
        )}
        {options.map((o) => {
          const on = o.value === value;
          const Icon = o.icon;
          return (
            <Pressable key={o.value} style={styles.segItem} onPress={() => onChange(o.value)}>
              {Icon && <Icon size={14} color={on ? c.text : c.text2} />}
              <T w="semi" size={13} color={on ? c.text : c.text2}>{o.label}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return <T w="semi" size={13} color={c.text2} style={{ marginTop: 16, marginBottom: 8 }}>{children}</T>;
}

export function Input({ style, mono, ...p }: TextInputProps & { mono?: boolean }) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      placeholderTextColor={c.text3}
      selectionColor={c.accent}
      {...p}
      onFocus={(e) => { setFocus(true); p.onFocus?.(e); }}
      onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
      style={[styles.input, { backgroundColor: c.card2, borderColor: focus ? c.accent : c.line, color: c.text, fontFamily: mono ? font.mono : font.regular }, style]}
    />
  );
}

export function DateField({ value, onChange, placeholder = 'Pick a date', clearable }: { value: string; onChange: (v: string) => void; placeholder?: string; clearable?: boolean }) {
  const { c } = useTheme();
  const open = () =>
    DateTimePickerAndroid.open({
      value: value ? parseISO(value) : new Date(),
      mode: 'date',
      onValueChange: (_e, d) => onChange(toISO(d)),
    });
  return (
    <Press onPress={open} style={[styles.input, styles.dateRow, { backgroundColor: c.card2, borderColor: c.line }]}>
      <CalendarDays size={16} color={c.text2} />
      <T size={15} color={value ? c.text : c.text3} style={{ flex: 1 }}>{value ? formatDate(value) : placeholder}</T>
      {clearable && value ? (
        <Pressable hitSlop={10} onPress={() => onChange('')}><X size={16} color={c.text3} /></Pressable>
      ) : null}
    </Press>
  );
}

/** Animated bottom sheet used for every form. Children receive `close` so they can animate out after saving. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const v = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  useEffect(() => {
    Animated.spring(v, { toValue: 1, speed: 14, bounciness: 3, useNativeDriver: true }).start();
  }, [v]);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(v, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onClose());
  }, [v, onClose]);
  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay, opacity: v }]}>
        <Pressable style={{ flex: 1 }} onPress={close} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
        <Animated.View
          style={[styles.sheet, { backgroundColor: c.card, borderColor: c.line, maxHeight: height - insets.top - 16, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }]}
        >
          <View style={[styles.handle, { backgroundColor: c.lineStrong }]} />
          <View style={styles.sheetHead}>
            <T w="serif" size={21} style={{ flex: 1 }}>{title}</T>
            <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close"><X size={20} color={c.text2} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: insets.bottom + 24 }}>
            {children(close)}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ErrorText({ children }: { children: string }) {
  const { c } = useTheme();
  return children ? <Appear key={children}><T w="medium" color={c.danger} style={{ marginTop: 14 }}>{children}</T></Appear> : null;
}

export function Empty({ icon: Icon, title, text }: { icon?: LucideIcon; title: string; text?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
      {Icon && <Icon size={26} color={c.text3} />}
      <T w="semi" size={16}>{title}</T>
      {text ? <T color={c.text3} style={{ textAlign: 'center' }}>{text}</T> : null}
    </View>
  );
}

export function Progress({ pct, color }: { pct: number; color: string }) {
  const { c } = useTheme();
  const target = Math.min(1, Math.max(0, pct / 100));
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration: 700, easing: ease, useNativeDriver: true }).start();
  }, [target, v]);
  return (
    <View style={[styles.track, { backgroundColor: c.card2 }]}>
      <Animated.View style={{ flex: 1, backgroundColor: color, borderRadius: 4, transformOrigin: 'left', transform: [{ scaleX: v }] }} />
    </View>
  );
}

/** Counts up (or down) to the new value. */
export function CountUp({ value, format, ...p }: TProps & { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const t0 = Date.now();
    let frame = 0;
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / 650);
      const n = k === 1 ? value : Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      from.current = n;
      setShown(n);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <T {...p} numberOfLines={1} adjustsFontSizeToFit>{format(shown)}</T>;
}

export function Stat({
  label, value, format, sub, icon: Icon, tone, i = 0, negative,
}: {
  label: string; value: number; format: (n: number) => string; sub?: string; icon?: LucideIcon;
  tone?: 'info' | 'good' | 'bad' | 'warn'; i?: number; negative?: boolean;
}) {
  const { c } = useTheme();
  const tones = { info: [c.info, c.infoBg], good: [c.accent, c.accentBg], bad: [c.danger, c.dangerBg], warn: [c.warn, c.warnBg] } as const;
  const [fg, bg] = tones[tone ?? 'info'];
  return (
    <Appear i={i} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={styles.statTop}>
          <T w="semi" size={10} color={c.text2} style={{ flex: 1, letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</T>
          {Icon && <View style={[styles.statIcon, { backgroundColor: bg }]}><Icon size={15} color={fg} /></View>}
        </View>
        <CountUp value={value} format={format} w="mono" size={22} color={negative ? c.danger : c.text} style={{ marginTop: 10 }} />
        {sub ? <T size={12} color={c.text2} style={{ marginTop: 6 }}>{sub}</T> : null}
      </View>
    </Appear>
  );
}

export function Fab({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} scale={0.88} label="Add transaction" style={[styles.fab, { backgroundColor: c.primary }]}>
      <Plus size={26} color={c.primaryFg} />
    </Press>
  );
}

/* ---------------------------------------------------------------- toasts */

type ToastFn = (message: string, tone?: 'ok' | 'error') => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback<ToastFn>((text, tone = 'ok') => {
    clearTimeout(timer.current);
    setMsg({ text, tone });
    Animated.spring(v, { toValue: 1, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setMsg(null));
    }, 3500);
  }, [v]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <Animated.View
          pointerEvents="none"
          style={[styles.toast, { top: insets.top + 8, backgroundColor: c.card2, borderColor: msg.tone === 'error' ? c.danger : c.accent, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}
        >
          <T w="medium">{msg.text}</T>
        </Animated.View>
      )}
    </ToastCtx.Provider>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 110 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 18, marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 18, borderRadius: radius.md, borderWidth: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  seg: { borderWidth: 1, borderRadius: radius.md, padding: 3 },
  segThumb: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 9 },
  segItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 9 },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  sheet: { flexShrink: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderBottomWidth: 0 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 10 },
  stat: { borderWidth: 1, borderRadius: radius.lg, padding: 16, flexGrow: 1 },
  statTop: { flexDirection: 'row', alignItems: 'center', minHeight: 30, gap: 6 },
  statIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 18, bottom: 18, width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', elevation: 8 },
  toast: { position: 'absolute', left: 16, right: 16, borderWidth: 1, borderRadius: radius.md, padding: 14, elevation: 10 },
});
