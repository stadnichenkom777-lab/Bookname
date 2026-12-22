import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Theme } from '../theme/AppTheme';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }) as string;

const SECTIONS: { title: string; body: string }[] = [
  {
    title: '1. Общие положения',
    body: 'Настоящая политика конфиденциальности описывает, как приложение «CBZ Reader» обращается с информацией при использовании вами приложения для чтения книг в формате CBZ. Пользуясь приложением, вы соглашаетесь с условиями этой политики.',
  },
  {
    title: '2. Какие данные хранит приложение',
    body: 'Приложение сохраняет созданные вами коллекции и названия книг, добавленные файлы книг (страницы, аудио и текстовые описания), а также историю чтения: какую книгу вы открывали, на какой странице остановились и когда читали. Эти данные хранятся только на вашем устройстве.',
  },
  {
    title: '3. Передача данных',
    body: 'Приложение не требует регистрации и не создаёт учётных записей. Мы не собираем, не передаём и не продаём ваши персональные данные третьим лицам. Приложение не содержит рекламы и не использует аналитику, поэтому сведения о вашем чтении не отправляются в интернет.',
  },
  {
    title: '4. Доступ к файлам',
    body: 'Приложение получает доступ только к тем файлам, которые вы сами выбираете при добавлении книги или дополнения. Остальные файлы на устройстве приложению недоступны. Файлы книг обрабатываются на устройстве и никуда не отправляются.',
  },
  {
    title: '5. Удаление данных',
    body: 'Вы можете в любой момент удалить книги из коллекции и записи из истории чтения прямо в приложении. Удаление приложения с устройства удаляет все сохранённые в нём коллекции и историю чтения без возможности восстановления.',
  },
  {
    title: '6. Изменения политики',
    body: 'Мы можем обновлять эту политику при изменении возможностей приложения. Актуальная версия всегда доступна на этом экране.',
  },
  {
    title: '7. Связь с разработчиком',
    body: 'Если у вас есть вопросы о конфиденциальности, вы можете связаться с разработчиком через страницу приложения в магазине приложений.',
  },
];

export default function PrivacyPolicyPage({ navigation }: any) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Назад"
        >
          <Ionicons name="arrow-back" size={22} color={Theme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Политика конфиденциальности</Text>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>ДОКУМЕНТ</Text>
        <Text style={styles.title}>Политика конфиденциальности</Text>
        <Text style={styles.updated}>Последнее обновление: декабрь 2026 г.</Text>

        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionBody}>{section.body}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    backgroundColor: Theme.colors.surface,
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: SERIF,
    fontSize: 17,
    fontWeight: '700',
    color: Theme.colors.text,
    flex: 1,
  },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 },
  kicker: {
    color: Theme.colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 8,
  },
  title: {
    fontFamily: SERIF,
    fontSize: 30,
    lineHeight: 36,
    color: Theme.colors.text,
    fontWeight: '700',
  },
  updated: {
    fontSize: 13,
    color: Theme.colors.textMuted,
    marginTop: 8,
    marginBottom: 20,
  },
  section: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 17,
    fontWeight: '700',
    color: Theme.colors.text,
    marginBottom: 8,
  },
  sectionBody: {
    fontSize: 15,
    lineHeight: 23,
    color: Theme.colors.textSecondary,
  },
});
