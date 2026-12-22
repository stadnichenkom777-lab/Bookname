import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { supabase } from '../supabase';
// Snapp injects the hosted reset page's address here when Supabase is connected.
import * as SnappKeys from '../keys';
// The template locale helper: the app's language when it registered translations.
import * as Locales from '../locales';
import { AUTH_STRINGS, authErrorText, authLanguage, fillEmail } from './AuthModal.strings';

// Email/password sign-in + sign-up modal backed by Supabase auth, in the app's language (en tr es fr ru de it pt).
// Session persistence is handled cross-platform (iOS + Android) by ../supabase,
// so this component works the same on both runtimes.
// Usage: <AuthModal visible={showAuth} onClose={() => setShowAuth(false)} />
// Optional language="es" fixes the language (a kit passes its config language); without it the modal follows the
// app's locales (textLocale) and then the phone.
interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  language?: string;
}

/**
 * Where the reset email should send people back to. Snapp writes this address into the app's keys
 * when Supabase is connected; passing it explicitly is more reliable than relying on the project's
 * Site URL, which can take minutes to take effect after a change. Falls back to the project setting.
 */
function resetRedirect(): { redirectTo: string } | undefined {
  const url = (SnappKeys as Record<string, string | undefined>).SNAPP_PASSWORD_RESET_URL;
  return url ? { redirectTo: url } : undefined;
}

function modalLanguage(prop?: string) {
  const i18n: any = (Locales as any).default;
  return authLanguage(prop, {
    textLocale: (Locales as any).textLocale,
    translations: i18n?.translations,
    phone: i18n?.locale,
  });
}

const AuthModal: React.FC<AuthModalProps> = ({ visible, onClose, language }) => {
  const s = AUTH_STRINGS[modalLanguage(language)];
  const [isLogin, setIsLogin] = useState(true);
  // "Forgot password": only the email is needed, so the password field is hidden.
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), resetRedirect());
        if (error) throw error;
        // Never reveal whether the account exists — that would let anyone probe for addresses.
        setSuccess(fillEmail(s.resetSent, email.trim()));
      } else if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose();
      } else {
        // signUp has TWO outcomes: with "Confirm email" off the project returns a session (the user
        // is signed in); with it on there is no session and Supabase emails a link instead. Without
        // this branch a signed-in user is told to "confirm your email" and left staring at the form.
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) onClose();
        else setSuccess(fillEmail(s.confirmSent, email.trim()));
      }
    } catch (err: any) {
      // Supabase's raw messages ("email rate limit exceeded") mean nothing to the person using the app.
      setError(authErrorText(err, s));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={styles.card}>
          <Text style={styles.title}>
            {forgot ? s.reset : isLogin ? s.welcome : s.create}
          </Text>
          <Text style={styles.subtitle}>
            {forgot ? s.resetSub : isLogin ? s.signInSub : s.signUpSub}
          </Text>

          <TextInput
            style={styles.input}
            placeholder={s.email}
            placeholderTextColor="#9ca3af"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          {!forgot && (
            <TextInput
              style={styles.input}
              placeholder={s.password}
              placeholderTextColor="#9ca3af"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          )}

          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!success && <Text style={styles.success}>{success}</Text>}

          <TouchableOpacity
            style={styles.button}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.buttonText}>
                {forgot ? s.sendReset : isLogin ? s.signIn : s.signUp}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              if (forgot) setForgot(false);
              else setIsLogin(!isLogin);
              setError('');
              setSuccess('');
            }}
          >
            <Text style={styles.toggle}>
              {forgot ? s.back : isLogin ? s.noAccount : s.haveAccount}
            </Text>
          </TouchableOpacity>

          {isLogin && !forgot && (
            <TouchableOpacity
              onPress={() => {
                setForgot(true);
                setError('');
                setSuccess('');
              }}
            >
              <Text style={styles.toggle}>{s.forgot}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity onPress={onClose}>
            <Text style={styles.close}>{s.cancel}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 28,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', textAlign: 'center' },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    marginBottom: 12,
  },
  error: { color: '#dc2626', fontSize: 13, marginBottom: 8 },
  success: { color: '#16a34a', fontSize: 13, marginBottom: 8 },
  button: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  toggle: { color: '#6b7280', fontSize: 13, textAlign: 'center', marginTop: 16 },
  close: { color: '#9ca3af', fontSize: 13, textAlign: 'center', marginTop: 12 },
});

export default AuthModal;
