import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Theme } from '../theme/AppTheme';

/**
 * A picture with text on it. Dark layers sit under the text, so it stays readable on any photo
 * (white text straight on a pale photo disappears). Plain views, not a gradient: they look the same
 * on the phone, in the web preview and in the built app.
 */
export default function HeroImage({
  uri,
  title,
  subtitle,
  height = 200,
  radius = 20,
  style,
  children,
}: {
  uri: string;
  title?: string;
  subtitle?: string;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const fonts = (Theme.typography as any).fontFamily || {};
  const hasText = !!(title || subtitle || children);
  return (
    <View style={[{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: Theme.colors.backgroundSecondary }, style]}>
      <Image source={{ uri }} contentFit="cover" style={StyleSheet.absoluteFill} />
      {hasText ? (
        <>
          <View style={styles.textArea}>
            {/* A stepped fade into the dark text area, so its top edge is soft and the rest of the picture stays clear. */}
            <View style={styles.fade} pointerEvents="none">
              {FADE.map((o) => <View key={o} style={[styles.fadeStep, { opacity: o }]} />)}
            </View>
            {title ? <Text style={[styles.title, fonts.heading ? { fontFamily: fonts.heading } : { fontWeight: '700' }]} numberOfLines={2}>{title}</Text> : null}
            {subtitle ? <Text style={[styles.subtitle, fonts.body ? { fontFamily: fonts.body } : null]} numberOfLines={2}>{subtitle}</Text> : null}
            {children}
          </View>
        </>
      ) : null}
    </View>
  );
}

const FADE = Array.from({ length: 16 }, (_, i) => (i + 1) / 17);

const styles = StyleSheet.create({
  // Only the text area is darkened (as dark as the old full shade + band together): a shade over the whole picture
  // turned light illustrations grey.
  textArea: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, backgroundColor: 'rgba(0,0,0,0.52)' },
  fade: { position: 'absolute', left: 0, right: 0, top: -40, height: 40 },
  fadeStep: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)' },
  title: { color: '#FFFFFF', fontSize: 24 },
  subtitle: { color: 'rgba(255,255,255,0.92)', fontSize: 15, marginTop: 4 },
});
