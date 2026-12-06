import { useState } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { AppText as Text, AppTextFontProvider, AppTextInput as TextInput } from '@/components/app-text';
import { useAuth } from '@/data/auth';
import { useMissionaries } from '@/data/missionaries';
import { PhotoImage, pickerBase64Option } from '@/data/photo-store';
import { colors, spacing } from '@/theme/colors';

type PlatformSymbolName = Exclude<SymbolViewProps['name'], string>;

export default function SettingsScreen() {
  const { user, signOut, updateAccountProfile, updatePreferences } = useAuth();
  const { missionaries } = useMissionaries();
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(user?.name ?? '');
  const [selectedPhoto, setSelectedPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [preferenceError, setPreferenceError] = useState('');

  const openProfileEditor = () => {
    setNameDraft(user?.name ?? '');
    setSelectedPhoto(null);
    setProfileError('');
    setProfileEditorOpen(true);
  };

  const choosePhoto = async () => {
    setProfileError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: pickerBase64Option ? 0.6 : 0.85,
        base64: pickerBase64Option,
      });
      if (!result.canceled) setSelectedPhoto(result.assets[0] ?? null);
    } catch {
      setProfileError('Could not open your photos. Please try again.');
    }
  };

  const saveProfile = async () => {
    if (!nameDraft.trim()) {
      setProfileError('Enter your name.');
      return;
    }
    setSavingProfile(true);
    setProfileError('');
    try {
      await updateAccountProfile({
        name: nameDraft,
        ...(selectedPhoto ? { photo: { uri: selectedPhoto.uri, mimeType: selectedPhoto.mimeType, base64: selectedPhoto.base64 } } : {}),
      });
      setProfileEditorOpen(false);
    } catch {
      setProfileError('Could not save your profile. Check your connection and try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const changeFeedNotification = async (missionaryId: string, value: boolean) => {
    setPreferenceError('');
    try {
      await updatePreferences({
        feedNotifications: {
          ...(user?.preferences.feedNotifications ?? {}),
          [missionaryId]: value,
        },
      });
    } catch {
      setPreferenceError('Could not save that preference. Please try again.');
    }
  };

  return (
    <AppTextFontProvider fontFamily="DM Sans">
      <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.pageTitle}>Settings</Text>

          <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={openProfileEditor} style={({ pressed }) => [styles.profileCard, pressed && styles.pressed]}>
            <ProfileAvatar photoUrl={user?.profilePhotoUrl} name={user?.name ?? ''} size={58} />
            <View style={styles.profileCopy}>
              <Text style={styles.profileName}>{user?.name || 'Your profile'}</Text>
              <Text style={styles.profileEmail}>{user?.email}</Text>
            </View>
            <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' }} tintColor={colors.textSecondary} size={18} />
          </Pressable>

          <SettingsSection title="Account">
            <SettingsRow icon="person.crop.circle" androidIcon="person" title="Manage profile" subtitle="Name and profile photo" onPress={openProfileEditor} />
            <SettingsRow icon="envelope" androidIcon="mail" title="Email" value={user?.email || 'Not available'} last />
          </SettingsSection>

          <SettingsSection title="Missionaries">
            {missionaries.length ? missionaries.map((missionary, index) => (
              <Pressable
                key={missionary.id}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${missionary.name} and relationship`}
                onPress={() => router.push({ pathname: '/add-missionary', params: { id: missionary.id } })}
                style={({ pressed }) => [styles.missionaryRow, index < missionaries.length - 1 && styles.rowDivider, pressed && styles.pressed]}>
                <View style={styles.missionaryIcon}>
                  <SymbolView name={{ ios: 'person.2', android: 'people', web: 'people' }} tintColor={colors.navy} size={17} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{missionary.name}</Text>
                  <Text style={styles.rowSubtitle}>My relationship: {missionary.relationship}</Text>
                </View>
                <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' }} tintColor={colors.textSecondary} size={17} />
              </Pressable>
            )) : (
              <Text style={styles.emptyText}>Add a missionary to manage your relationship with them.</Text>
            )}
          </SettingsSection>

          <SettingsSection title="Preferences">
            {missionaries.length ? missionaries.map((missionary, index) => (
              <PreferenceRow
                key={missionary.id}
                icon="bell"
                androidIcon="notifications_none"
                title="Updates posted on feed"
                subtitle={`Notify me when someone posts on ${missionary.shortName}'s feed`}
                value={user?.preferences.feedNotifications[missionary.id] ?? false}
                onValueChange={(value) => void changeFeedNotification(missionary.id, value)}
                last={index === missionaries.length - 1}
              />
            )) : (
              <Text style={styles.emptyText}>Add a missionary to choose feed notifications.</Text>
            )}
            {!!preferenceError && <Text accessibilityRole="alert" style={styles.inlineError}>{preferenceError}</Text>}
          </SettingsSection>

          <SettingsSection title="Add a missionary">
            <Pressable accessibilityRole="button" onPress={() => router.push('/add-missionary')} style={({ pressed }) => [styles.addMissionaryButton, pressed && styles.pressed]}>
              <View style={styles.addIcon}>
                <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={colors.white} size={17} />
              </View>
              <Text style={styles.addMissionaryText}>Add a missionary</Text>
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={colors.textSecondary} size={16} />
            </Pressable>
          </SettingsSection>

          <Pressable accessibilityRole="button" onPress={() => void signOut()} style={({ pressed }) => [styles.logOutButton, pressed && styles.pressed]}>
            <SymbolView name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }} tintColor={colors.white} size={18} />
            <Text style={styles.logOutText}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={profileEditorOpen} animationType="slide" onRequestClose={() => setProfileEditorOpen(false)}>
        <AppTextFontProvider fontFamily="DM Sans">
          <View style={styles.editorScreen}>
            <View style={styles.editorHeader}>
              <Pressable accessibilityRole="button" accessibilityLabel="Close profile editor" onPress={() => setProfileEditorOpen(false)} style={styles.editorCloseButton}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={colors.navy} size={18} />
              </Pressable>
              <Text style={styles.editorTitle}>Manage profile</Text>
              <View style={styles.editorHeaderSpacer} />
            </View>
            <ScrollView contentContainerStyle={styles.editorContent} keyboardShouldPersistTaps="handled">
              <View style={styles.photoEditor}>
                <View style={styles.editorAvatar}>
                  {selectedPhoto ? (
                    <Image source={{ uri: selectedPhoto.uri }} style={styles.editorAvatarImage} />
                  ) : user?.profilePhotoUrl ? (
                    <PhotoImage accessibilityLabel="Profile photo" url={user.profilePhotoUrl} style={styles.editorAvatarImage} />
                  ) : (
                    <Text style={styles.avatarInitial}>{user?.name.charAt(0).toUpperCase() || '?'}</Text>
                  )}
                </View>
                <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={({ pressed }) => [styles.changePhotoButton, pressed && styles.pressed]}>
                  <SymbolView name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} tintColor={colors.navy} size={16} />
                  <Text style={styles.changePhotoText}>{selectedPhoto || user?.profilePhotoUrl ? 'Change photo' : 'Upload profile photo'}</Text>
                </Pressable>
              </View>
              <Text style={styles.fieldLabel}>Profile name</Text>
              <TextInput
                accessibilityLabel="Profile name"
                autoCapitalize="words"
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Your name"
                placeholderTextColor="#7C8995"
                style={styles.profileInput}
              />
              <Text style={styles.fieldLabel}>Email</Text>
              <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{user?.email}</Text></View>
              {!!profileError && <Text accessibilityRole="alert" style={styles.inlineError}>{profileError}</Text>}
              <Pressable accessibilityRole="button" disabled={savingProfile} onPress={() => void saveProfile()} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, savingProfile && styles.disabled]}>
                <Text style={styles.saveButtonText}>{savingProfile ? 'Saving…' : 'Save profile'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </AppTextFontProvider>
      </Modal>
    </AppTextFontProvider>
  );
}

function ProfileAvatar({ photoUrl, name, size }: { photoUrl?: string; name: string; size: number }) {
  return (
    <View style={[styles.profileAvatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {photoUrl ? (
        <PhotoImage accessibilityLabel={`${name} profile photo`} url={photoUrl} style={styles.profileAvatarImage} />
      ) : (
        <Text style={styles.profileAvatarInitial}>{name.charAt(0).toUpperCase() || '?'}</Text>
      )}
    </View>
  );
}

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

function SettingsRow({ icon, androidIcon, title, subtitle, value, onPress, last }: {
  icon: NonNullable<PlatformSymbolName['ios']>;
  androidIcon: NonNullable<PlatformSymbolName['android']>;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  const row = (
    <>
      <View style={styles.rowIcon}><SymbolView name={{ ios: icon, android: androidIcon, web: androidIcon }} tintColor={colors.navy} size={17} /></View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
      </View>
      {value ? <Text style={styles.valueText}>{value}</Text> : onPress ? <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={colors.textSecondary} size={16} /> : null}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.settingsRow, !last && styles.rowDivider, pressed && styles.pressed]}>{row}</Pressable>
  ) : (
    <View style={[styles.settingsRow, !last && styles.rowDivider]}>{row}</View>
  );
}

function PreferenceRow({ icon, androidIcon, title, subtitle, value, onValueChange, last }: {
  icon: NonNullable<PlatformSymbolName['ios']>;
  androidIcon: NonNullable<PlatformSymbolName['android']>;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.settingsRow, !last && styles.rowDivider]}>
      <View style={styles.rowIcon}><SymbolView name={{ ios: icon, android: androidIcon, web: androidIcon }} tintColor={colors.navy} size={17} /></View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ false: '#D5DDE4', true: '#88B0E0' }} thumbColor={colors.white} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FA' },
  scrollContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.lg },
  pageTitle: { color: colors.navy, fontFamily: 'Bowlby One', fontSize: 30, fontWeight: '400', textTransform: 'uppercase' },
  profileCard: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: colors.white },
  profileAvatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: 'rgba(136, 176, 224, 0.4)' },
  profileAvatarImage: { width: '100%', height: '100%' },
  profileAvatarInitial: { color: colors.navy, fontSize: 26, fontWeight: '700' },
  profileCopy: { flex: 1, gap: 3 },
  profileName: { color: colors.navy, fontSize: 17, fontWeight: '700' },
  profileEmail: { color: colors.textSecondary, fontSize: 13 },
  section: { gap: spacing.xs },
  sectionTitle: { paddingHorizontal: spacing.xs, color: colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase' },
  sectionCard: { overflow: 'hidden', paddingHorizontal: spacing.md, borderRadius: 14, backgroundColor: colors.white },
  settingsRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  rowIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  rowSubtitle: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  valueText: { maxWidth: '48%', color: colors.textSecondary, fontSize: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF1F4' },
  missionaryRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  missionaryIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  emptyText: { paddingVertical: spacing.md, color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  addMissionaryButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  addIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.navy },
  addMissionaryText: { flex: 1, color: colors.navy, fontSize: 14, fontWeight: '600' },
  logOutButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm, borderRadius: 12, backgroundColor: colors.navy },
  logOutText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  inlineError: { paddingVertical: spacing.xs, color: '#A12626', fontSize: 13, lineHeight: 18 },
  editorScreen: { flex: 1, backgroundColor: '#F6F8FA' },
  editorHeader: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#E3E8ED', backgroundColor: colors.white },
  editorCloseButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#F0F4F7' },
  editorTitle: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  editorHeaderSpacer: { width: 36 },
  editorContent: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.xxl },
  photoEditor: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  editorAvatar: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 56, backgroundColor: '#E2ECF7' },
  editorAvatarImage: { width: '100%', height: '100%' },
  avatarInitial: { color: colors.navy, fontSize: 44, fontWeight: '700' },
  changePhotoButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: 20, backgroundColor: '#EAF2F8' },
  changePhotoText: { color: colors.navy, fontSize: 13, fontWeight: '600' },
  fieldLabel: { marginTop: spacing.sm, color: colors.navy, fontSize: 13, fontWeight: '700' },
  profileInput: { minHeight: 48, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 10, color: colors.text, fontSize: 15, backgroundColor: colors.white },
  readOnlyField: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: 10, backgroundColor: '#EDEFF2' },
  readOnlyText: { color: colors.textSecondary, fontSize: 14 },
  saveButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, borderRadius: 10, backgroundColor: colors.navy },
  saveButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.76 },
});
