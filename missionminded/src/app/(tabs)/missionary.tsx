import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText as Text, AppTextFontProvider } from '@/components/app-text';
import { MissionDetails } from '../../components/mission-details';
import { MissionaryPicker } from '@/components/missionary-picker';
import { formatMissionaryCode } from '@/data/missionary-code';
import { useMissionaries } from '@/data/missionaries';
import { usePhotoUri } from '@/data/photo-store';
import { calculateReturnHomeDate, parseMissionDate, type MissionaryDetails } from '@/data/repository';
import { colors, spacing } from '@/theme/colors';

function getMissionProgress(missionary: MissionaryDetails, now = new Date()) {
  const startDate = missionary.moments
    .filter((moment) => ['core-assigned', 'core-serving', 'core-mtc'].includes(moment.id ?? ''))
    .map((moment) => parseMissionDate(moment.when))
    .filter((date): date is Date => date !== null)
    .sort((left, right) => left.getTime() - right.getTime())[0];
  const homeMoment = missionary.moments.find((moment) => moment.id === 'core-home' && parseMissionDate(moment.when))
    ?? missionary.moments.find((moment) => moment.phase === 'home' && parseMissionDate(moment.when));
  if (!startDate) return null;

  const endDate = parseMissionDate(homeMoment?.when)
    ?? calculateReturnHomeDate(startDate, missionary.missionLength);
  if (!endDate) return null;

  const dayMs = 24 * 60 * 60 * 1000;
  const toUtcDay = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const startDay = toUtcDay(startDate);
  const endDay = toUtcDay(endDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const totalMissionDays = Math.round((endDay - startDay) / dayMs);
  if (totalMissionDays <= 0) return null;

  const daysElapsed = Math.min(totalMissionDays, Math.max(0, Math.floor((toUtcDay(today) - startDay) / dayMs)));
  const daysLeftUntilHome = Math.max(0, Math.ceil((endDay - toUtcDay(today)) / dayMs));
  return {
    daysRemaining: daysLeftUntilHome,
    percent: (daysElapsed / totalMissionDays) * 100,
  };
}

export default function MissionaryTabScreen() {
  const { missionaries, getById, selectedId, deleteMissionary } = useMissionaries();
  const missionary = getById(selectedId) ?? missionaries[0];
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const profilePhotoUri = usePhotoUri(missionary?.profilePhotoUrl);
  const missionProgress = missionary ? getMissionProgress(missionary) : null;

  if (!missionary) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent}>
        <AppTextFontProvider fontFamily="DM Sans">
          <View style={styles.content}>
            <Text style={styles.pageTitle}>Missionary</Text>
            <Text style={styles.caption}>Add a Missionary to see their mission details.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/add-missionary')} style={styles.dashedButton}>
              <Text style={styles.dashedButtonText}>+ Add a Missionary</Text>
            </Pressable>
          </View>
        </AppTextFontProvider>
      </ScrollView>
    );
  }

  const handleDeleteMissionary = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteMissionary(missionary.id);
      router.replace('/');
    } catch {
      setDeleteError('Could not delete this missionary. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <AppTextFontProvider fontFamily="DM Sans">
        <View style={styles.content}>
        <Text style={styles.pageTitle}>Missionary</Text>
        <MissionaryPicker />

        <View style={styles.missionaryIdentity}>
          <View style={styles.profilePhotoFrame}>
            {profilePhotoUri ? (
              <Image source={{ uri: profilePhotoUri }} contentFit="cover" style={styles.profilePhoto} />
            ) : (
              <Text accessibilityElementsHidden style={styles.profileInitials}>
                {`${missionary.firstName.charAt(0)}${missionary.lastName.charAt(0)}`.toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.missionaryInfo}>
            <Text accessibilityRole="header" style={styles.missionaryName}>
              {missionary.title} {missionary.firstName} {missionary.lastName}
            </Text>
            <View style={styles.missionProgressRow}>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={missionProgress
                  ? `Mission progress, ${missionProgress.daysRemaining} days until home`
                  : 'Mission progress unavailable; add an MTC date'}
                accessibilityValue={missionProgress
                  ? { min: 0, max: 100, now: missionProgress.percent }
                  : undefined}
                style={styles.missionProgressTrack}>
                {missionProgress && (
                  <View style={[styles.missionProgressFill, { width: `${missionProgress.percent}%` }]} />
                )}
              </View>
              <View style={styles.missionProgressCopy}>
                <Text style={styles.missionProgressPercent}>
                  {missionProgress ? `${Math.round(missionProgress.percent)}%` : '--%'}
                </Text>
                <Text style={styles.missionProgressDone}>done</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.codeCard}>
          <View style={styles.codeCopy}>
            <Text style={styles.codeLabel}>MISSIONARY CODE</Text>
            <Text style={styles.codeHint}>
              {missionary.isCodeOwner === false
                ? `Others can find ${missionary.firstName} with this code.`
                : `Share this so family can find ${missionary.title} ${missionary.lastName}.`}
            </Text>
          </View>
          <Text
            selectable
            accessibilityLabel={missionary.code ? `Missionary code ${missionary.code.split('').join(' ')}` : 'Missionary code is being created'}
            style={missionary.code ? styles.codeValue : styles.codePending}>
            {missionary.code ? formatMissionaryCode(missionary.code) : 'Creating…'}
          </Text>
        </View>

        <Text style={styles.eyebrow}>MISSION DETAILS</Text>
        <MissionDetails
          missionary={missionary}
          onPressMap={() => router.push({
            pathname: '/mission-map',
            params: { missionId: missionary.missionId, missionName: missionary.missionName },
          })}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/missionary/[id]', params: { id: missionary.id } })}
          style={({ pressed }) => [styles.journeyButton, pressed && styles.pressed]}>
          <Text style={styles.journeyButtonText}>View {missionary.title} {missionary.lastName}&apos;s timeline</Text>
          <Text accessibilityElementsHidden style={styles.journeyButtonText}>›</Text>
        </Pressable>

        <View style={styles.missionaryActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/add-missionary', params: { id: missionary.id } })}
            style={({ pressed }) => [styles.editDetailsButton, pressed && styles.pressed]}>
            <Text style={styles.editDetailsButtonText}>Edit missionary details</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={deleting}
            onPress={() => {
              setDeleteError('');
              setConfirmDelete(true);
            }}
            style={({ pressed }) => [styles.deleteMissionaryButton, pressed && styles.pressed, deleting && styles.disabled]}>
            <Text style={styles.deleteMissionaryButtonText}>Delete missionary</Text>
          </Pressable>
          {confirmDelete && (
            <View style={styles.deleteConfirmation}>
              <Text style={styles.deleteConfirmationText}>
                Delete {missionary.name}? This removes this missionary and their saved journey details.
              </Text>
              <View style={styles.confirmationActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={deleting}
                  onPress={() => setConfirmDelete(false)}
                  style={({ pressed }) => [styles.cancelDeleteButton, pressed && styles.pressed, deleting && styles.disabled]}>
                  <Text style={styles.cancelDeleteText}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={deleting}
                  onPress={() => void handleDeleteMissionary()}
                  style={({ pressed }) => [styles.confirmDeleteButton, pressed && styles.pressed, deleting && styles.disabled]}>
                  <Text style={styles.confirmDeleteText}>{deleting ? 'Deleting...' : 'Confirm delete'}</Text>
                </Pressable>
              </View>
              {!!deleteError && <Text accessibilityRole="alert" style={styles.deleteError}>{deleteError}</Text>}
            </View>
          )}
        </View>
        </View>
      </AppTextFontProvider>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  scrollContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md },
  pageTitle: { color: colors.navy, fontFamily: 'Bowlby One', fontSize: 30, fontWeight: '400', textTransform: 'uppercase' },
  caption: { color: colors.textSecondary, fontSize: 14 },
  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D6DEE6',
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  codeCopy: { flex: 1, minWidth: 0, gap: 2 },
  codeLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  codeHint: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  codeValue: { color: colors.navy, fontFamily: 'Bowlby One', fontSize: 22, fontWeight: '400', letterSpacing: 1.5, fontVariant: ['tabular-nums'] },
  codePending: { color: colors.textSecondary, fontSize: 13 },
  missionaryIdentity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.xs },
  missionaryInfo: { flex: 1, minWidth: 0, gap: spacing.xs },
  profilePhotoFrame: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 44,
    backgroundColor: '#EEF4FA',
  },
  profilePhoto: { width: '100%', height: '100%' },
  profileInitials: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  missionaryName: { color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  missionProgressRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 4 },
  missionProgressTrack: { flex: 1, height: 10, overflow: 'hidden', borderRadius: 999, backgroundColor: '#E2ECF7' },
  missionProgressFill: { height: '100%', borderRadius: 999, backgroundColor: '#88B0E0' },
  missionProgressCopy: { alignItems: 'flex-end' },
  missionProgressPercent: { color: colors.navy, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  missionProgressDone: { alignSelf: 'flex-start', marginTop: -2, color: colors.textSecondary, fontSize: 12, lineHeight: 14 },
  eyebrow: { marginTop: spacing.xs, color: colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  journeyButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: 12,
  },
  journeyButtonText: { color: colors.navy, fontSize: 15, fontWeight: '700' },
  missionaryActions: { gap: spacing.sm, paddingTop: spacing.sm },
  editDetailsButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.navy,
  },
  editDetailsButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  deleteMissionaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A12626',
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  deleteMissionaryButtonText: { color: '#A12626', fontSize: 15, fontWeight: '700' },
  deleteConfirmation: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2B8B8',
    borderRadius: 10,
    backgroundColor: '#FFF8F8',
  },
  deleteConfirmationText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  confirmationActions: { flexDirection: 'row', gap: spacing.sm },
  cancelDeleteButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  cancelDeleteText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  confirmDeleteButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#A12626',
  },
  confirmDeleteText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  deleteError: { color: '#A12626', fontSize: 13 },
  disabled: { opacity: 0.6 },
  dashedButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.navy,
    borderRadius: 12,
  },
  dashedButtonText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.78 },
});
