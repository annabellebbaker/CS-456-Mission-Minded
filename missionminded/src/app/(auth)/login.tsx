import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { useAuth } from '@/data/auth';
import { colors, spacing } from '@/theme/colors';

export default function LoginScreen() {
  const { signIn, createAccount, setupError, previewWithSampleData } = useAuth();
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleLogin = async () => {
    if (creatingAccount && !name.trim()) {
      setError('Enter your name to create an account.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSaving(true);
    try {
      if (creatingAccount) await createAccount(name, email, password);
      else await signIn(email, password);
      setError('');
    } catch (caughtError) {
      const code = (caughtError as { code?: string })?.code;
      setError(setupError || (code === 'auth/email-already-in-use'
        ? 'An account already uses that email. Log in instead.'
        : code === 'auth/invalid-email'
          ? 'Enter a valid email address.'
          : code === 'auth/weak-password'
            ? 'Choose a password with at least 6 characters.'
            : creatingAccount
              ? 'Could not create your account. Check your connection and try again.'
              : 'Email or password did not match an account.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.brand}>
            <Image
              source={require('../../../assets/images/missionminded-smalllogo.png')}
              style={styles.brandLogo}
              contentFit="contain"
              accessibilityLabel="MissionMinded logo"
            />
          </View>

          <View style={styles.card}>
            {!!setupError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {setupError}
              </Text>
            )}
            {creatingAccount && (
              <View style={styles.field}>
                <Text style={styles.label}>NAME</Text>
                <TextInput
                  accessibilityLabel="Name"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  textContentType="name"
                  style={styles.textInput}
                />
              </View>
            )}
            <View style={styles.field}>
              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                accessibilityLabel="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                style={styles.textInput}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>PASSWORD</Text>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  accessibilityLabel="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!passwordVisible}
                  underlineColorAndroid="transparent"
                  autoCapitalize="none"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={() => void handleLogin()}
                  style={styles.passwordInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                  accessibilityState={{ selected: passwordVisible }}
                  hitSlop={8}
                  onPress={() => setPasswordVisible((visible) => !visible)}
                  style={styles.passwordVisibilityButton}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"
                      stroke={colors.navy}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <Circle cx={12} cy={12} r={3} stroke={colors.navy} strokeWidth={1.8} />
                    {!passwordVisible && (
                      <Path
                        d="m4 20 16-16"
                        stroke={colors.navy}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                    )}
                  </Svg>
                </Pressable>
              </View>
            </View>

            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void handleLogin()}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}>
              <Text style={styles.primaryButtonText}>{saving ? 'Please wait…' : creatingAccount ? 'Create account' : 'Log in'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => {
                setCreatingAccount((value) => !value);
                setError('');
              }}
              style={({ pressed }) => [styles.modeButton, pressed && styles.pressed]}>
              <Text style={styles.modeButtonText}>
                {creatingAccount ? 'Already have an account? Log in' : 'Create an account'}
              </Text>
            </Pressable>
            {__DEV__ && (
              <Pressable
                accessibilityRole="button"
                onPress={previewWithSampleData}
                style={({ pressed }) => [styles.modeButton, pressed && styles.pressed]}>
                <Text style={styles.previewButtonText}>Preview with sample data (dev only)</Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brandBlue,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  brand: {
    alignItems: 'center',
  },
  brandLogo: {
    width: '100%',
    maxWidth: 260,
    aspectRatio: 1,
  },
  card: {
    width: '90%',
    maxWidth: 320,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  label: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  textInput: {
    minHeight: 46,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    color: colors.text,
    fontSize: 15,
    backgroundColor: colors.white,
  },
  passwordInputContainer: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  passwordInput: {
    flex: 1,
    minHeight: 44,
    paddingLeft: spacing.md,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    color: colors.text,
    fontSize: 15,
  },
  passwordVisibilityButton: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    color: '#FFE3E3',
    fontSize: 14,
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.bubbleBlue,
  },
  primaryButtonText: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: '700',
  },
  modeButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  modeButtonText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  previewButtonText: { color: '#DCE9FA', fontSize: 13, textDecorationLine: 'underline' },
  disabled: { opacity: 0.6 },
  pressed: {
    opacity: 0.75,
  },
});
