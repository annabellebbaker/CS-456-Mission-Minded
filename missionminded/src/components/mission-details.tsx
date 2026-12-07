import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { MissionMap } from '@/components/mission-map';
import { useMissionaries } from '@/data/missionaries';
import { useMissionBoundary } from '@/data/mission-boundary-loader';
import { useNearestMissionTemple } from '@/data/nearest-temple';
import type { MissionaryDetails } from '@/data/repository';
import { colors, spacing } from '@/theme/colors';

type DetailKey = 'companion' | 'area' | 'leaders' | 'office' | 'missionaryEmail';

function dateValue(value: string) {
  const slashDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (slashDate) return new Date(Number(slashDate[3]), Number(slashDate[1]) - 1, Number(slashDate[2]));
  if (isoDate) return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  return null;
}

function formatDate(date: Date) {
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;
}

function CalendarPicker({ value, onSelect }: { value: string; onSelect: (date: string) => void }) {
  const initialDate = dateValue(value) ?? new Date();
  const [month, setMonth] = useState(() => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
  const days = useMemo(() => {
    const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cellCount = Math.ceil((firstWeekday + dayCount) / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => {
      const date = new Date(month.getFullYear(), month.getMonth(), index - firstWeekday + 1);
      return { date, inMonth: date.getMonth() === month.getMonth() };
    });
  }, [month]);
  const selectedDate = dateValue(value);

  return (
    <View style={styles.calendar}>
      <View style={styles.calendarHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.calendarNav}>
          <Text style={styles.calendarNavText}>‹</Text>
        </Pressable>
        <Text style={styles.calendarTitle}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.calendarNav}>
          <Text style={styles.calendarNavText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.calendarGrid}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
          <View key={day} style={styles.weekday}><Text style={styles.weekdayText}>{day}</Text></View>
        ))}
        {days.map(({ date, inMonth }) => {
          const selected = selectedDate?.toDateString() === date.toDateString();
          return (
            <Pressable
              key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              accessibilityState={{ selected }}
              onPress={() => onSelect(formatDate(date))}
              style={[styles.calendarDay, !inMonth && styles.calendarDayOutside, selected && styles.calendarDaySelected]}>
              <Text style={[styles.calendarDayText, !inMonth && styles.calendarDayOutsideText, selected && styles.calendarDaySelectedText]}>
                {date.getDate()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DetailValue({ label, value, emptyText }: { label: string; value: string | null; emptyText?: string }) {
  return (
    <View style={styles.detailValue}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={value ? styles.detailText : styles.unavailableText}>{value || emptyText || ''}</Text>
    </View>
  );
}

function AddDetailButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Add ${label}`} onPress={onPress} style={styles.addButton}>
      <Text style={styles.addButtonText}>+</Text>
    </Pressable>
  );
}

/** Map, companion, area, leaders and mission office. Used on the Missionary tab and the journey page. */
export function MissionDetails({ missionary, onPressMap }: { missionary: MissionaryDetails; onPressMap?: () => void }) {
  const { updateMissionDetails } = useMissionaries();
  const details = missionary.missionDetails;
  const boundaryState = useMissionBoundary(missionary.missionId, missionary.missionName);
  const templeState = useNearestMissionTemple(missionary.missionId, missionary.missionName, boundaryState);
  const [editor, setEditor] = useState<DetailKey | null>(null);
  const [name, setName] = useState('');
  const [since, setSince] = useState('');
  const [officeStreet, setOfficeStreet] = useState('');
  const [officeCity, setOfficeCity] = useState('');
  const [officeRegion, setOfficeRegion] = useState('');
  const [officePostalCode, setOfficePostalCode] = useState('');
  const [officeCountry, setOfficeCountry] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const openEditor = (key: DetailKey) => {
    setEditor(key);
    setSaveError('');
    setShowCalendar(false);
    if (key === 'companion') {
      setName(details.companion ?? '');
      setSince(details.companionSince ?? '');
    } else if (key === 'area') {
      setName(details.area ?? '');
      setSince(details.areaSince ?? '');
    } else if (key === 'leaders') {
      setName(details.leaders ?? '');
      setSince('');
    } else if (key === 'missionaryEmail') {
      setName(details.missionaryEmail ?? '');
      setSince('');
    } else {
      setOfficeStreet(details.officeStreet ?? details.office ?? '');
      setOfficeCity(details.officeCity ?? '');
      setOfficeRegion(details.officeRegion ?? '');
      setOfficePostalCode(details.officePostalCode ?? '');
      setOfficeCountry(details.officeCountry ?? '');
    }
  };

  const saveEditor = async () => {
    if (!editor) return;
    setSaving(true);
    setSaveError('');
    try {
      const value = name.trim() || null;
      if (editor === 'companion') {
        await updateMissionDetails(missionary.id, { companion: value, companionSince: since || null });
      } else if (editor === 'area') {
        await updateMissionDetails(missionary.id, { area: value, areaSince: since || null });
      } else if (editor === 'leaders') {
        await updateMissionDetails(missionary.id, { leaders: value });
      } else if (editor === 'missionaryEmail') {
        await updateMissionDetails(missionary.id, { missionaryEmail: value });
      } else {
        const addressParts = [
          officeStreet.trim(),
          [officeCity.trim(), officeRegion.trim(), officePostalCode.trim()].filter(Boolean).join(', '),
          officeCountry.trim(),
        ].filter(Boolean);
        await updateMissionDetails(missionary.id, {
          office: addressParts.join('\n') || null,
          officeStreet: officeStreet.trim() || null,
          officeCity: officeCity.trim() || null,
          officeRegion: officeRegion.trim() || null,
          officePostalCode: officePostalCode.trim() || null,
          officeCountry: officeCountry.trim() || null,
        });
      }
      setEditor(null);
    } catch {
      setSaveError('Could not save these details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const editorTitle = editor === 'companion' ? 'Companion' : editor === 'area' ? 'Area' : editor === 'leaders' ? 'Mission leaders' : editor === 'missionaryEmail' ? 'Missionary email' : 'Mission office';

  const openMissionaryEmail = () => {
    const email = details.missionaryEmail?.trim();
    if (!email) return;
    const gmailWebComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`;

    if (Platform.OS === 'web') {
      void Linking.openURL(gmailWebComposeUrl).catch(() => {
        Alert.alert('Unable to open Gmail', 'Please try again from your browser.');
      });
      return;
    }

    void Linking.openURL(`googlegmail:///co?to=${encodeURIComponent(email)}`).catch(() => {
      void Linking.openURL(gmailWebComposeUrl).catch(() => {
        Alert.alert('Unable to open Gmail', 'Gmail could not be opened on this device.');
      });
    });
  };

  return (
    <View style={styles.detailsContent}>
      {boundaryState.status === 'ready' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open full map of the ${boundaryState.boundary.name}`} onPress={onPressMap}>
          <MissionMap boundary={boundaryState.boundary} />
        </Pressable>
      ) : (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.mapPlaceholder, boundaryState.status === 'loading' && styles.mapLoading]}>
          {boundaryState.status === 'loading' && <ActivityIndicator color={colors.navy} />}
          <Text style={styles.mutedText}>
            {boundaryState.status === 'loading'
              ? `Loading the ${missionary.missionName || 'mission'} map…`
              : "We couldn't find a map for this mission yet."}
          </Text>
        </View>
      )}
      <View style={styles.detailPanel}>
        <View style={styles.detailHeader}>
          <View style={styles.detailHeaderValue}>
            <Text style={styles.detailLabel}>MISSIONARY EMAIL</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={details.missionaryEmail ? `Email ${details.missionaryEmail}` : 'Missionary email not set'}
              accessibilityState={{ disabled: !details.missionaryEmail }}
              disabled={!details.missionaryEmail}
              onPress={openMissionaryEmail}
              style={({ pressed }) => [styles.emailRow, pressed && !!details.missionaryEmail && styles.emailPressed]}>
              <SymbolView
                name={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
                tintColor={colors.navy}
                size={18}
              />
              <Text style={details.missionaryEmail ? styles.emailText : styles.unavailableText}>
                {details.missionaryEmail || 'Manually add missionary email here'}
              </Text>
            </Pressable>
          </View>
          <AddDetailButton label="missionary email" onPress={() => openEditor('missionaryEmail')} />
        </View>
      </View>
      <View style={styles.detailGrid}>
        <View style={styles.detailTile}>
          <View style={styles.detailHeader}>
            <View style={styles.detailHeaderValue}><DetailValue label="COMPANION" value={details.companion} emptyText="Manually add companion here" /></View>
            <AddDetailButton label="companion" onPress={() => openEditor('companion')} />
          </View>
          {!!details.companionSince && <Text style={styles.sinceText}>Since {details.companionSince}</Text>}
        </View>
        <View style={styles.detailTile}>
          <View style={styles.detailHeader}>
            <View style={styles.detailHeaderValue}><DetailValue label="AREA" value={details.area} emptyText="Manually add area here" /></View>
            <AddDetailButton label="area" onPress={() => openEditor('area')} />
          </View>
          {!!details.areaSince && <Text style={styles.sinceText}>Since {details.areaSince}</Text>}
        </View>
      </View>
      <View style={styles.detailPanel}>
        <View style={styles.detailHeader}>
          <View style={styles.detailHeaderValue}><DetailValue label="MISSION LEADERS" value={details.leaders} emptyText="Manually add mission leaders here" /></View>
          <AddDetailButton label="mission leaders" onPress={() => openEditor('leaders')} />
        </View>
      </View>
      <View style={styles.detailPanel}>
        <View style={styles.detailHeader}>
          <View style={styles.detailHeaderValue}><DetailValue label="MISSION OFFICE" value={details.office} emptyText="Manually add mission office here" /></View>
          <AddDetailButton label="mission office" onPress={() => openEditor('office')} />
        </View>
      </View>
      <View style={styles.detailPanel}>
        <DetailValue
          label="TEMPLE IN MISSION"
          value={templeState.status === 'ready'
            ? templeState.temple.name
            : templeState.status === 'loading'
              ? 'Finding the closest temple…'
              : templeState.status === 'no-temple'
                ? 'No temple currently in mission boundaries'
                : 'Temple information unavailable'}
        />
      </View>
      <Modal visible={editor !== null} transparent animationType="fade" onRequestClose={() => setEditor(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable accessibilityLabel="Close details popup" onPress={() => setEditor(null)} style={styles.modalScrim} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add {editorTitle}</Text>
            <ScrollView style={styles.modalFields} contentContainerStyle={styles.modalFieldsContent} keyboardShouldPersistTaps="handled">
              {(editor === 'companion' || editor === 'area') ? (
                <>
                <Text style={styles.inputLabel}>Name</Text>
                <TextInput
                  accessibilityLabel="Name"
                  autoCapitalize="words"
                  value={name}
                  onChangeText={setName}
                  placeholder={editor === 'companion' ? 'Companion name' : 'Area name'}
                  placeholderTextColor="#6F7C88"
                  style={styles.textInput}
                />
                <Text style={styles.inputLabel}>Since</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={since ? `Choose start date. Selected ${since}` : 'Choose start date'}
                  accessibilityState={{ expanded: showCalendar }}
                  onPress={() => setShowCalendar((visible) => !visible)}
                  style={styles.datePickerButton}>
                  <Text style={[styles.datePickerText, !since && styles.placeholder]}>{since || 'Choose a date'}</Text>
                  <View style={styles.calendarIcon}><View style={styles.calendarIconHeader} /></View>
                </Pressable>
                {showCalendar && <CalendarPicker value={since} onSelect={(value) => { setSince(value); setShowCalendar(false); }} />}
                </>
              ) : editor === 'missionaryEmail' ? (
                <>
                  <Text style={styles.inputLabel}>Missionary email</Text>
                  <TextInput
                    accessibilityLabel="Missionary email"
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    value={name}
                    onChangeText={setName}
                    placeholder="name@example.com"
                    placeholderTextColor="#6F7C88"
                    style={styles.textInput}
                  />
                </>
              ) : editor === 'office' ? (
                <>
                <Text style={styles.inputLabel}>Street address</Text>
                <TextInput accessibilityLabel="Street address" autoCapitalize="words" value={officeStreet} onChangeText={setOfficeStreet} placeholder="Street address" placeholderTextColor="#6F7C88" style={styles.textInput} />
                <Text style={styles.inputLabel}>City</Text>
                <TextInput accessibilityLabel="City" autoCapitalize="words" value={officeCity} onChangeText={setOfficeCity} placeholder="City" placeholderTextColor="#6F7C88" style={styles.textInput} />
                <Text style={styles.inputLabel}>State/region</Text>
                <TextInput accessibilityLabel="State or region" autoCapitalize="words" value={officeRegion} onChangeText={setOfficeRegion} placeholder="State or region" placeholderTextColor="#6F7C88" style={styles.textInput} />
                <Text style={styles.inputLabel}>ZIP/postal code</Text>
                <TextInput accessibilityLabel="ZIP or postal code" value={officePostalCode} onChangeText={setOfficePostalCode} placeholder="ZIP or postal code" placeholderTextColor="#6F7C88" style={styles.textInput} />
                <Text style={styles.inputLabel}>Country</Text>
                <TextInput accessibilityLabel="Country" autoCapitalize="words" value={officeCountry} onChangeText={setOfficeCountry} placeholder="Country" placeholderTextColor="#6F7C88" style={styles.textInput} />
                </>
              ) : (
                <>
                  <Text style={styles.inputLabel}>Mission leaders</Text>
                  <TextInput
                    accessibilityLabel="Mission leaders"
                    autoCapitalize="words"
                    value={name}
                    onChangeText={setName}
                    placeholder="President and Sister Smith"
                    placeholderTextColor="#6F7C88"
                    style={styles.textInput}
                  />
                </>
              )}
            </ScrollView>
            {!!saveError && <Text accessibilityRole="alert" style={styles.saveError}>{saveError}</Text>}
            <View style={styles.modalActions}>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => setEditor(null)} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void saveEditor()} style={[styles.saveButton, saving && styles.disabled]}>
                <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  detailsContent: { gap: spacing.md },
  mutedText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  mapLoading: { height: 220, gap: spacing.sm },
  mapPlaceholder: {
    height: 140,
    paddingHorizontal: spacing.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D6DEE6',
    borderRadius: 12,
    backgroundColor: '#EAF2F8',
  },
  detailGrid: { flexDirection: 'row', gap: spacing.sm },
  detailTile: { flex: 1, minWidth: 0, padding: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 12, backgroundColor: colors.white },
  detailPanel: { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 12, backgroundColor: colors.white },
  detailHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  emailRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xs },
  emailPressed: { opacity: 0.72 },
  emailText: { flexShrink: 1, color: colors.navy, fontSize: 15, textDecorationLine: 'underline' },
  detailHeaderValue: { flex: 1, minWidth: 0 },
  detailValue: { gap: spacing.xs },
  detailLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  detailText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  unavailableText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  sinceText: { marginTop: spacing.xs, color: colors.textSecondary, fontSize: 12 },
  addButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -4, borderRadius: 14, backgroundColor: '#EAF2F8' },
  addButtonText: { color: colors.navy, fontSize: 21, lineHeight: 25, fontWeight: '500' },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(7, 24, 41, 0.48)' },
  modalCard: { width: '100%', maxWidth: 420, maxHeight: '90%', gap: spacing.sm, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.white },
  modalFields: { flexShrink: 1 },
  modalFieldsContent: { gap: spacing.sm },
  modalTitle: { marginBottom: spacing.xs, color: colors.navy, fontSize: 20, fontWeight: '700' },
  inputLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  textInput: { minHeight: 46, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9, color: colors.text, fontSize: 15, backgroundColor: colors.white },
  datePickerButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.white },
  datePickerText: { color: colors.text, fontSize: 15 },
  placeholder: { color: '#6F7C88' },
  calendarIcon: { width: 17, height: 17, overflow: 'hidden', borderWidth: 1.5, borderColor: colors.navy, borderRadius: 3 },
  calendarIconHeader: { height: 5, borderBottomWidth: 1.5, borderBottomColor: colors.navy, backgroundColor: '#EAF2F8' },
  calendar: { gap: spacing.xs, padding: spacing.sm, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 10, backgroundColor: colors.white },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calendarNav: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: '#F0F4F7' },
  calendarNavText: { color: colors.navy, fontSize: 22, lineHeight: 26 },
  calendarTitle: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.2857%', height: 25, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  calendarDay: { width: '14.2857%', height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  calendarDayOutside: { opacity: 0.45 },
  calendarDaySelected: { backgroundColor: colors.navy },
  calendarDayText: { color: colors.text, fontSize: 13 },
  calendarDayOutsideText: { color: colors.textSecondary },
  calendarDaySelectedText: { color: colors.white, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  cancelButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 9 },
  cancelText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  saveButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.navy },
  saveButtonText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  saveError: { color: '#A12626', fontSize: 13 },
  disabled: { opacity: 0.6 },
});
