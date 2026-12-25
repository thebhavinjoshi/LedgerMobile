import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { font, useTheme } from '../theme';
import { ease, T } from './kit';
import { useMoney } from '../prefs';

const APath = Animated.createAnimatedComponent(Path);
const ARect = Animated.createAnimatedComponent(Rect);

/** Round axis values (0, 2k, 4k, ...) covering `max`. */
function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [0, 1, 2, 3, 4];
  const raw = max / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}

export interface Series { key: string; label: string; color: string; values: number[] }

function useGrow(dep: string) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 900, easing: ease, useNativeDriver: false }).start();
  }, [dep, v]);
  return v;
}

/** Line or bar chart over months. Tap a column to see its values. */
export function AxisChart({ labels, series, type }: { labels: string[]; series: Series[]; type: 'line' | 'bar' }) {
  const { c } = useTheme();
  const { money, compact } = useMoney();
  const [w, setW] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const grow = useGrow(JSON.stringify([w, series.map((s) => s.values)]));
  const H = 230;
  const ticks = niceTicks(Math.max(0, ...series.flatMap((s) => s.values)));
  const top = ticks[ticks.length - 1] ?? 1;
  const left = Math.max(...ticks.map((t) => compact(t).length)) * 6.5 + 10;
  const iw = Math.max(0, w - left - 6);
  const ih = H - 36;
  const y = (v: number) => 8 + ih - (v / top) * ih;
  const band = labels.length ? iw / labels.length : 0;
  const x = (i: number) => left + band * i + band / 2;
  const every = band < 30 ? 2 : 1;

  return (
    <View>
      <View style={styles.legend}>
        {series.map((s) => (
          <View key={s.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <T size={12} color={c.text2}>{s.label}{pick !== null ? `  ${money(s.values[pick] ?? 0)}` : ''}</T>
          </View>
        ))}
      </View>
      <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {ticks.map((t) => (
              <G key={t}>
                <Line x1={left} x2={left + iw} y1={y(t)} y2={y(t)} stroke={t === 0 ? c.lineStrong : c.line} strokeDasharray={t === 0 ? undefined : '3 5'} />
                <SvgText x={left - 8} y={y(t) + 3.5} fontSize={10} fontFamily={font.regular} fill={c.text3} textAnchor="end">{compact(t)}</SvgText>
              </G>
            ))}
            {pick !== null && <Rect x={left + band * pick} y={8} width={band} height={ih} fill={c.hover} opacity={0.7} />}
            {type === 'line' &&
              series.map((s) => {
                const pts = s.values.map((v, i) => [x(i), y(v)] as const);
                const len = pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0), 0) || 1;
                return (
                  <G key={s.key}>
                    <APath
                      d={pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')}
                      stroke={s.color} strokeWidth={2.25} fill="none" strokeLinecap="round" strokeLinejoin="round"
                      strokeDasharray={[len, len]}
                      strokeDashoffset={grow.interpolate({ inputRange: [0, 1], outputRange: [len, 0] })}
                    />
                    {pts.map((p, i) => <Circle key={i} cx={p[0]} cy={p[1]} r={pick === i ? 5 : 3} fill={s.color} />)}
                  </G>
                );
              })}
            {type === 'bar' &&
              series.map((s, si) => {
                const bw = Math.max(2, Math.min(14, (band * 0.7) / series.length - 2));
                return s.values.map((v, i) => {
                  const h = v > 0 ? Math.max(2, y(0) - y(v)) : 0;
                  return (
                    <ARect
                      key={`${s.key}${i}`} x={x(i) - (series.length * (bw + 2)) / 2 + si * (bw + 2)} width={bw} rx={Math.min(4, bw / 2)} fill={s.color}
                      y={grow.interpolate({ inputRange: [0, 1], outputRange: [y(0), y(0) - h] })}
                      height={grow.interpolate({ inputRange: [0, 1], outputRange: [0, h] })}
                    />
                  );
                });
              })}
            {labels.map((l, i) =>
              i % every === (labels.length - 1) % every ? (
                <SvgText key={l + i} x={x(i)} y={H - 6} fontSize={10} fontFamily={font.regular} fill={c.text3} textAnchor="middle">{l}</SvgText>
              ) : null,
            )}
          </Svg>
        )}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', paddingLeft: left, paddingRight: 6 }]}>
          {labels.map((l, i) => (
            <Pressable key={l + i} style={{ flex: 1 }} onPress={() => setPick(pick === i ? null : i)} accessibilityLabel={`${l} values`} />
          ))}
        </View>
      </View>
    </View>
  );
}

export interface Slice { label: string; amount: number; color: string }

export function Donut({ slices, active, onActive }: { slices: Slice[]; active: number | null; onActive: (i: number | null) => void }) {
  const { c } = useTheme();
  const { money } = useMoney();
  const size = 196;
  const stroke = 24;
  const r = (size - stroke - 4) / 2;
  const C = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.amount, 0);
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spin.setValue(0);
    Animated.timing(spin, { toValue: 1, duration: 700, easing: ease, useNativeDriver: true }).start();
  }, [total, spin]);
  let offset = 0;
  const sel = active === null ? undefined : slices[active];
  return (
    <View style={{ alignSelf: 'center', width: size, height: size }}>
      <Animated.View style={{ opacity: spin, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }, { scale: spin.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.card2} strokeWidth={stroke} />
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            {total > 0 &&
              slices.map((s, i) => {
                const len = (s.amount / total) * C;
                const vis = Math.max(0, len - (slices.length > 1 ? Math.min(3, len * 0.3) : 0));
                const el = (
                  <Circle
                    key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color}
                    strokeWidth={active === i ? stroke + 4 : stroke} strokeDasharray={[vis, C - vis]} strokeDashoffset={-offset}
                    opacity={active === null || active === i ? 1 : 0.35}
                  />
                );
                offset += len;
                return el;
              })}
          </G>
        </Svg>
      </Animated.View>
      <Pressable style={styles.center} onPress={() => onActive(null)}>
        <T w="mono" size={19}>{money(sel?.amount ?? total)}</T>
        <T size={12} color={c.text3}>{sel?.label ?? 'Total spent'}</T>
      </Pressable>
    </View>
  );
}

export function Ring({ pct, color }: { pct: number; color: string }) {
  const { c } = useTheme();
  const size = 64;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const grow = useGrow(String(pct));
  const fill = (Math.min(100, pct) / 100) * C;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.card2} strokeWidth={stroke} />
        {pct > 0 && (
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <APath
              d={`M ${size / 2 + r} ${size / 2} A ${r} ${r} 0 1 1 ${size / 2 - r} ${size / 2} A ${r} ${r} 0 1 1 ${size / 2 + r} ${size / 2}`}
              fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={[C, C]}
              strokeDashoffset={grow.interpolate({ inputRange: [0, 1], outputRange: [C, C - fill] })}
            />
          </G>
        )}
      </Svg>
      <T w="mono" size={12}>{Math.round(pct)}%</T>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  center: { position: 'absolute', top: 40, left: 40, right: 40, bottom: 40, alignItems: 'center', justifyContent: 'center' },
});
