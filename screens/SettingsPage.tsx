import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Theme } from '../theme/AppTheme';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;

export default function SettingsPage({ navigation }: any) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>ПРИЛОЖЕНИЕ</Text>
        <Text style={styles.title}>Настройки</Text>
        <Text style={styles.subtitle}>Сведения о приложении и ваших данных.</Text>

        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.75}
          onPress={() => navigation.navigate('PrivacyPolicy')}
          accessibilityRole="button"
          accessibilityLabel="Политика конфиденциальности"
        >
          <View style={styles.rowIcon}>
            <Ionicons name="shield-checkmark-outline" size={20} color={Theme.colors.accent} />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Политика конфиденциальности</Text>
            <Text style={styles.rowSub}>Как приложение обращается с вашими данными</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Theme.colors.textMuted} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.colors.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 },
  kicker: {
    color: Theme.colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 8,
  },
  title: {
    fontFamily: SERIF,
    fontSize: 34,
    lineHeight: 40,
    color: Theme.colors.text,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: Theme.colors.textSecondary,
    marginTop: 8,
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 14,
    gap: 12,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: Theme.colors.backgroundSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1 },
  rowTitle: {
    fontFamily: SERIF,
    fontSize: 17,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  rowSub: { fontSize: 13, color: Theme.colors.textSecondary, marginTop: 3, lineHeight: 18 },
});
