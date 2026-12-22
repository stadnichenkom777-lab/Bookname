import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from '../supabase';
import { AppTheme } from '../theme/AppTheme';

// In-app account deletion (App Store guideline 5.1.1(v), Google Play account deletion policy).
// Any app where people create an account must let them delete it from inside the app.
//
// Usage (on the settings or profile screen, only while a user is signed in):
//   <DeleteAccountButton onDeleted={() => navigation.navigate('Home')} />
//
// Flow: tap -> inline confirmation -> supabase.rpc('delete_my_account') deletes the user's rows
// and the auth user on the server -> optional local cleanup -> local sign-out -> onDeleted().
//
// The database function must exist. Declare it in snapp-migration.sql (safe to re-run):
//
//   create or replace function public.delete_my_account()
//   returns void
//   language plpgsql
//   security definer
//   set search_path = public
//   as $$
//   begin
//     if auth.uid() is null then
//       raise exception 'not authenticated';
//     end if;
//     -- One line per table that holds this user's rows (child tables first).
//     delete from public.posts where user_id = auth.uid();
//     delete from public.profiles where id = auth.uid();
//     delete from auth.users where id = auth.uid();
//   end;
//   $$;
//   revoke execute on function public.delete_my_account() from public, anon;
//   grant execute on function public.delete_my_account() to authenticated;

const DEFAULT_LABELS = {
  button: 'Delete account',
  confirmTitle: 'Delete your account?',
  confirmBody: 'Your account and all of your data will be removed for good. This cannot be undone.',
  confirm: 'Delete permanently',
  cancel: 'Cancel',
  notReady: 'Account deletion is not available yet. Please try again later.',
  failed: 'We could not delete your account right now. Please try again.',
};

interface DeleteAccountButtonProps {
  /** Called after the account is deleted and the user is signed out (for example: go to the start screen). */
  onDeleted?: () => void;
  /** Optional: clear data kept on the device (AsyncStorage keys, cached profile) before signing out. */
  clearLocalData?: () => Promise<void>;
  /** Optional: translated texts, for apps in another language. */
  labels?: Partial<typeof DEFAULT_LABELS>;
}

/** PostgREST answers PGRST202 (or 404) when the function was never created in this database. */
function isMissingFunction(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return code === 'PGRST202' || code === '42883' || message.includes('could not find the function');
}

const DeleteAccountButton: React.FC<DeleteAccountButtonProps> = ({ onDeleted, clearLocalData, labels }) => {
  const text = { ...DEFAULT_LABELS, ...(labels || {}) };
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setLoading(true);
    setError('');
    try {
      const { error: rpcError } = await supabase.rpc('delete_my_account');
      if (rpcError) {
        console.warn('[DeleteAccount] delete_my_account failed:', rpcError.message);
        setError(isMissingFunction(rpcError) ? text.notReady : text.failed);
        return;
      }
      if (clearLocalData) await clearLocalData();
      // The auth user no longer exists on the server, so only the local session is cleared.
      await supabase.auth.signOut({ scope: 'local' });
      setConfirming(false);
      onDeleted?.();
    } catch (err: any) {
      console.warn('[DeleteAccount] failed:', err?.message || err);
      setError(text.failed);
    } finally {
      setLoading(false);
    }
  };

  if (!confirming) {
    return (
      <TouchableOpacity style={styles.row} onPress={() => setConfirming(true)} accessibilityRole="button">
        <Text style={styles.rowText}>{text.button}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{text.confirmTitle}</Text>
      <Text style={styles.body}>{text.confirmBody}</Text>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <TouchableOpacity style={styles.danger} onPress={handleDelete} disabled={loading} accessibilityRole="button">
        {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.dangerText}>{text.confirm}</Text>}
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.cancel}
        onPress={() => {
          setConfirming(false);
          setError('');
        }}
        disabled={loading}
        accessibilityRole="button"
      >
        <Text style={styles.cancelText}>{text.cancel}</Text>
      </TouchableOpacity>
    </View>
  );
};

// Theme colors are read defensively: a theme may not define every key yet.
const themeColors: any = (AppTheme as any)?.colors || {};
function color(fallback: string, ...keys: string[]): string {
  for (const k of keys) if (typeof themeColors[k] === 'string') return themeColors[k];
  return fallback;
}
const dangerColor = color('#EF4444', 'danger', 'error');
const colors = {
  border: color('rgba(0,0,0,0.12)', 'border'),
  surface: color('transparent', 'surface', 'card'),
  text: color('#111827', 'text'),
  textSecondary: color('#6b7280', 'textSecondary'),
};

const styles = StyleSheet.create({
  row: { minHeight: 48, justifyContent: 'center', paddingVertical: 12 },
  rowText: { color: dangerColor, fontSize: 16, fontWeight: '600' },
  panel: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    marginVertical: 8,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  body: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  error: { color: dangerColor, fontSize: 13, marginBottom: 10 },
  danger: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: dangerColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  cancelText: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
});

export default DeleteAccountButton;
