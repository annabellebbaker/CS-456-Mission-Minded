import { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { MissionMap } from '@/components/mission-map';
import { useMissionaries } from '@/data/missionaries';
import { useMissionBoundary } from '@/data/mission-boundary-loader';
import type { MissionaryDetails } from '@/data/repository';
import { colors, spacing } from '@/theme/colors';

type DetailKey = 'companion' | 'area' | 'leaders' | 'office';

const unavailableDetail = "Some details aren't released yet.";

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

function DetailValue({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.detailValue}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={value ? styles.detailText : styles.unavailableText}>{value || unavailableDetail}</Text>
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
  const [editor, setEditor] = useState<DetailKey | null>(null);
  const [name, setName] = useState('');
  const [since, setSince] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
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
    } else {
      setName(details.office ?? '');
      setSince('');
      setPhone(details.phone ?? '');
      setEmail(details.email ?? '');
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
      } else {
        await updateMissionDetails(missionary.id, { office: value, phone: phone.trim() || null, email: email.trim() || null });
      }
      setEditor(null);
    } catch {
      setSaveError('Could not save these details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const editorTitle = editor === 'companion' ? 'Companion' : editor === 'area' ? 'Area' : editor === 'leaders' ? 'Mission leaders' : 'Mission office';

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
      <View style={styles.detailGrid}>
        <View style={styles.detailTile}>
          <View style={styles.detailHeader}>
            <View style={styles.detailHeaderValue}><DetailValue label="COMPANION" value={details.companion} /></View>
            <AddDetailButton label="companion" onPress={() => openEditor('companion')} />
          </View>
          {!!details.companionSince && <Text style={styles.sinceText}>Since {details.companionSince}</Text>}
        </View>
        <View style={styles.detailTile}>
          <View style={styles.detailHeader}>
            <View style={styles.detailHeaderValue}><DetailValue label="AREA" value={details.area} /></View>
            <AddDetailButton label="area" onPress={() => openEditor('area')} />
          </View>
          {!!details.areaSince && <Text style={styles.sinceText}>Since {details.areaSince}</Text>}
        </View>
      </View>
      <View style={styles.detailPanel}>
        <View style={styles.detailHeader}>
          <View style={styles.detailHeaderValue}><DetailValue label="MISSION LEADERS" value={details.leaders} /></View>
          <AddDetailButton label="mission leaders" onPress={() => openEditor('leaders')} />
        </View>
      </View>
      <View style={styles.detailPanel}>
        <View style={styles.detailHeader}>
          <View style={styles.detailHeaderValue}><DetailValue label="MISSION OFFICE" value={details.office} /></View>
          <AddDetailButton label="mission office" onPress={() => openEditor('office')} />
        </View>
        <View style={styles.officeActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !details.phone }}
            disabled={!details.phone}
            style={[styles.officeButton, !details.phone && styles.officeButtonDisabled]}>
            <Text style={styles.officeButtonText}>Call</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !details.email }}
            disabled={!details.email}
            style={[styles.officeButton, !details.email && styles.officeButtonDisabled]}>
            <Text style={styles.officeButtonText}>Email</Text>
          </Pressable>
        </View>
      </View>
      <Text style={styles.unavailableNote}>{unavailableDetail} These fields can fill in as the missionary shares them.</Text>

      <Modal visible={editor !== null} transparent animationType="fade" onRequestClose={() => setEditor(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable accessibilityLabel="Close details popup" onPress={() => setEditor(null)} style={styles.modalScrim} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add {editorTitle}</Text>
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
            ) : (
              <>
                <Text style={styles.inputLabel}>{editor === 'leaders' ? 'Mission leaders' : 'Office address'}</Text>
                <TextInput
                  accessibilityLabel={editor === 'leaders' ? 'Mission leaders' : 'Office address'}
                  autoCapitalize="words"
                  value={name}
                  onChangeText={setName}
                  placeholder={editor === 'leaders' ? 'President and Sister Smith' : 'Street, city'}
                  placeholderTextColor="#6F7C88"
                  multiline={editor === 'office'}
                  style={[styles.textInput, editor === 'office' && styles.multilineInput]}
                />
                {editor === 'office' && (
                  <>
                    <Text style={styles.inputLabel}>Phone</Text>
                    <TextInput accessibilityLabel="Mission office phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone number" placeholderTextColor="#6F7C88" style={styles.textInput} />
                    <Text style={styles.inputLabel}>Email</Text>
                    <TextInput accessibilityLabel="Mission office email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="Email address" placeholderTextColor="#6F7C88" style={styles.textInput} />
                  </>
                )}
              </>
            )}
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
  detailHeaderValue: { flex: 1, minWidth: 0 },
  detailValue: { gap: spacing.xs },
  detailLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  detailText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  unavailableText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  sinceText: { marginTop: spacing.xs, color: colors.textSecondary, fontSize: 12 },
  addButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -4, borderRadius: 14, backgroundColor: '#EAF2F8' },
  addButtonText: { color: colors.navy, fontSize: 21, lineHeight: 25, fontWeight: '500' },
  officeActions: { flexDirection: 'row', gap: spacing.sm },
  officeButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.navy, borderRadius: 8 },
  officeButtonDisabled: { borderColor: '#B9C4CE', backgroundColor: '#F6F8FA' },
  officeButtonText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  unavailableNote: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, paddingHorizontal: spacing.xs },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(7, 24, 41, 0.48)' },
  modalCard: { width: '100%', maxWidth: 420, maxHeight: '90%', gap: spacing.sm, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.white },
  modalTitle: { marginBottom: spacing.xs, color: colors.navy, fontSize: 20, fontWeight: '700' },
  inputLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  textInput: { minHeight: 46, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9, color: colors.text, fontSize: 15, backgroundColor: colors.white },
  multilineInput: { minHeight: 72, paddingTop: spacing.sm, textAlignVertical: 'top' },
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
