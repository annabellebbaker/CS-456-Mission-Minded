import { Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { useMissionaries } from '@/data/missionaries';
import { colors, spacing } from '@/theme/colors';

/** Chips for choosing which missionary the Missionary and Updates tabs show. */
export function MissionaryPicker({ variant = 'chips', style }: { variant?: 'chips' | 'tabs'; style?: StyleProp<ViewStyle> }) {
  const { missionaries, selectedId, setSelectedId } = useMissionaries();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={[styles.row, variant === 'tabs' && styles.tabsRow]}>
      {missionaries.map((missionary) => {
        const selected = missionary.id === selectedId;
        return (
          <Pressable
            key={missionary.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => setSelectedId(missionary.id)}
            style={({ pressed }) => [
              variant === 'tabs' ? styles.tab : styles.chip,
              selected && (variant === 'tabs' ? styles.tabSelected : styles.chipSelected),
              pressed && styles.pressed,
            ]}>
            <Text style={[
              styles.chipText,
              variant === 'tabs' && styles.tabText,
              selected && variant !== 'tabs' && styles.chipTextSelected,
              selected && variant === 'tabs' && styles.tabTextSelected,
            ]}>
              {missionary.shortName}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  tabsRow: { width: '100%', gap: 0, borderBottomWidth: 1, borderBottomColor: '#D6DEE6' },
  tab: { minWidth: 110, flexGrow: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabSelected: { borderBottomColor: colors.brandBlue },
  tabText: { color: colors.textSecondary, fontWeight: '500' },
  tabTextSelected: { color: colors.navy, fontWeight: '700' },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#D6DEE6',
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  chipSelected: { borderColor: colors.navy, backgroundColor: colors.navy },
  chipText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  chipTextSelected: { color: colors.white },
  pressed: { opacity: 0.78 },
});
