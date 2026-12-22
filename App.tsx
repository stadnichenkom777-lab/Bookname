 import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from './theme/AppTheme';
import { LibraryProvider } from './contexts/LibraryContext';
import CollectionPage from './screens/CollectionPage';
import AddBookPage from './screens/AddBookPage';
import HistoryPage from './screens/HistoryPage';
import ReaderPage from './screens/ReaderPage';
import SettingsPage from './screens/SettingsPage';
import PrivacyPolicyPage from './screens/PrivacyPolicyPage';
import ExportImportPage from './screens/ExportImportPage';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Theme.colors.accent,
    background: Theme.colors.background,
    card: Theme.colors.surface,
    text: Theme.colors.text,
    border: Theme.colors.border,
    notification: Theme.colors.accent,
  },
};

const TAB_ICONS: Record<string, [string, string]> = {
  Collection: ['library-outline', 'library'],
  AddBook: ['add-circle-outline', 'add-circle'],
  History: ['time-outline', 'time'],
  ExportImport: ['swap-vertical-outline', 'swap-vertical'],
  Settings: ['settings-outline', 'settings'],
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: Theme.colors.accent,
        tabBarInactiveTintColor: Theme.colors.selection.inactive,
        tabBarStyle: {
          backgroundColor: Theme.colors.surface,
          borderTopColor: Theme.colors.border,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ focused, color, size }) => {
          const pair = TAB_ICONS[route.name] || ['book-outline', 'book'];
          return <Ionicons name={(focused ? pair[1] : pair[0]) as any} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Collection" component={CollectionPage} options={{ title: 'Коллекция' }} />
      <Tab.Screen name="AddBook" component={AddBookPage} options={{ title: 'Добавить' }} />
      <Tab.Screen name="History" component={HistoryPage} options={{ title: 'История' }} />
      <Tab.Screen name="ExportImport" component={ExportImportPage} options={{ title: 'Экспорт' }} />
      <Tab.Screen name="Settings" component={SettingsPage} options={{ title: 'Настройки' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <NavigationContainer theme={navTheme}>
          <StatusBar barStyle="dark-content" backgroundColor={Theme.colors.background} />
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen
              name="Reader"
              component={ReaderPage}
              options={{
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: Theme.colors.black },
              }}
            />
            <Stack.Screen
              name="PrivacyPolicy"
              component={PrivacyPolicyPage}
              options={{ animation: 'slide_from_right' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}
