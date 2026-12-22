import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '../theme/AppTheme';

type Props = {
  label: string;
  percent: number;
};

export default function ImportProgress({ label, percent }: Props) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.pct}>{p}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${p}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  label: { flex: 1, fontSize: 13, fontWeight: '600', color: Theme.colors.text, paddingRight: 8 },
  pct: { fontSize: 12, fontWeight: '700', color: Theme.colors.accent },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Theme.colors.backgroundSecondary,
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: 4, backgroundColor: Theme.colors.accent },
});
