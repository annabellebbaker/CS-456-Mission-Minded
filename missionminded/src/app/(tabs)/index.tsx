import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { AppText as Text } from "@/components/app-text";
import { photoContentPosition } from "@/components/photo-positioner";
import { getCountdownParts, getNextMilestone } from "@/data/countdown";
import { useMissionaries } from "@/data/missionaries";
import { usePhotoUri } from "@/data/photo-store";
import type { MissionaryDetails } from "@/data/repository";
import { useNow } from "@/hooks/use-now";
import { colors, spacing } from "@/theme/colors";
import ameliaPhoto from "../../../assets/images/missionary-amelia.jpg";
import annabellePhoto from "../../../assets/images/missionary-annabelle.png";
import miloPhoto from "../../../assets/images/missionary-milo.png";

type InspirationCardData = {
  id: string;
  missionaryName: string;
  image: number;
};

const inspirationCards = [
  {
    id: "amelia-baker",
    missionaryName: "Sister Amelia Baker",
    image: ameliaPhoto,
  },
  {
    id: "annabelle-baker",
    missionaryName: "Sister Annabelle Baker",
    image: annabellePhoto,
  },
  {
    id: "milo-thatch",
    missionaryName: "Elder Milo Thatch",
    image: miloPhoto,
  },
] satisfies InspirationCardData[];

function normalizeMissionaryName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Annabelle's bundled photos, matched by name. Used when no photo was uploaded. */
function getBundledImage(missionary: MissionaryDetails): number | undefined {
  const names = [missionary.name, `${missionary.title} ${missionary.firstName} ${missionary.lastName}`].map(normalizeMissionaryName);
  return inspirationCards.find((card) => names.includes(normalizeMissionaryName(card.missionaryName)))?.image;
}

/** Big day count over the photo, like "21 DAYS UNTIL home". */
function Countdown({ missionary, now }: { missionary: MissionaryDetails; now: Date }) {
  // Phones get smaller type so the number and caption fit inside the 190px card.
  const compact = useWindowDimensions().width < 500;
  const target = getNextMilestone(missionary, now);
  if (!target) return null;
  const { days } = getCountdownParts(target.date, now);

  return (
    <View accessible accessibilityLabel={`${days} ${days === 1 ? "day" : "days"} until ${target.label} for ${missionary.name}`}>
      <Text style={[styles.countdownNumber, compact && styles.countdownNumberCompact]}>{days}</Text>
      <View style={styles.countdownCaption}>
        <Text style={[styles.countdownUnit, compact && styles.countdownUnitCompact]}>{days === 1 ? "DAY" : "DAYS"} UNTIL </Text>
        <Text
          style={[styles.countdownTarget, compact && styles.countdownTargetCompact]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {target.label}
        </Text>
      </View>
    </View>
  );
}

type ActionIconName = NonNullable<SymbolViewProps["name"]>;

/** Same icons as the Missionary and Updates tabs, so the buttons point at the pages they open. */
const detailsIcon: ActionIconName = { ios: "globe.americas.fill", android: "public", web: "public" };
const updatesIcon: ActionIconName = { ios: "book.closed.fill", android: "menu_book", web: "menu_book" };

function ActionButton({ label, accessibilityLabel, icon, onPress }: {
  label: string;
  accessibilityLabel: string;
  icon: ActionIconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
    >
      <SymbolView name={icon} tintColor={colors.white} size={13} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function InspirationCard({
  name,
  image: bundledImage,
  missionary,
  now,
}: {
  name: string;
  image?: number;
  missionary?: MissionaryDetails;
  now: Date;
}) {
  const { setSelectedId } = useMissionaries();
  // An uploaded photo wins over the bundled one.
  const uploadedUri = usePhotoUri(missionary?.photoUrl);
  const image = uploadedUri ? { uri: uploadedUri } : missionary?.photoUrl ? undefined : bundledImage;

  const openTab = (pathname: "/missionary" | "/updates") => {
    if (!missionary) return;
    setSelectedId(missionary.id);
    router.navigate(pathname);
  };

  return (
    <View style={[styles.card, !missionary && styles.cardUnavailable]}>
      {/* The photo opens the timeline. It's a sibling of the buttons so they aren't nested. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${name}'s missionary page`}
        accessibilityState={{ disabled: !missionary }}
        disabled={!missionary}
        onPress={() => {
          if (missionary) {
            router.push({ pathname: "/missionary/[id]", params: { id: missionary.id } });
          }
        }}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.cardPressed]}
      >
        {image ? (
          <Image
            source={image}
            style={[StyleSheet.absoluteFill, styles.cardImage]}
            contentFit="cover"
            contentPosition={uploadedUri ? photoContentPosition(missionary?.photoPosition) : "center"}
            transition={150}
          />
        ) : (
          // No photo yet: a brand-blue card with a faint logo mark.
          <View style={styles.photoFallback}>
            <Image
              source={require("../../../assets/images/brand/logo-white.png")}
              style={styles.fallbackLogo}
              contentFit="contain"
            />
          </View>
        )}
      </Pressable>

      {missionary && (
        <View style={styles.cardOverlay} pointerEvents="box-none">
          <View style={styles.countdownColumn} pointerEvents="none">
            {/* ScopeOne has no bold weight, so a second copy nudged 0.7px over thickens the strokes a little. */}
            <View style={styles.cardNameWrap}>
              <Text style={styles.cardName} numberOfLines={1}>{missionary.shortName}</Text>
              <Text style={[styles.cardName, styles.cardNameOverlay]} numberOfLines={1} aria-hidden>
                {missionary.shortName}
              </Text>
            </View>
            <Countdown missionary={missionary} now={now} />
          </View>
          <View style={styles.cardActions}>
            <ActionButton
              label="Details"
              accessibilityLabel={`Mission details for ${missionary.name}`}
              icon={detailsIcon}
              onPress={() => openTab("/missionary")}
            />
            <ActionButton
              label="Updates"
              accessibilityLabel={`Updates for ${missionary.name}`}
              icon={updatesIcon}
              onPress={() => openTab("/updates")}
            />
          </View>
        </View>
      )}
    </View>
  );
}

/**
 * Faded example photo with a "+" that opens the add form. Shown on its own when nobody has
 * been added yet, and after the real cards so there's always a way to add another.
 */
function AddMissionaryCard({ image, label }: { image: number; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push("/add-missionary")}
      style={({ pressed }) => [styles.card, styles.addCard, pressed && styles.cardPressed]}
    >
      <Image
        accessible={false}
        source={image}
        style={[StyleSheet.absoluteFill, styles.cardImage, styles.addCardImage]}
        contentFit="cover"
      />
      <View style={styles.addCardContent} pointerEvents="none">
        <View style={styles.addCardPlus}>
          {/* Two bars instead of a "+" glyph, so it sits dead-center regardless of font metrics. */}
          <View style={styles.addCardPlusBarH} />
          <View style={styles.addCardPlusBarV} />
        </View>
        <Text style={styles.addCardLabel}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** How many "+" cards to show: three on an empty home page, then fewer as people are added. */
function getPlaceholderCount(missionaryCount: number) {
  if (missionaryCount === 0) return inspirationCards.length;
  return Math.max(1, inspirationCards.length - missionaryCount);
}

export default function HomeScreen() {
  const { missionaries } = useMissionaries();
  const now = useNow();

  return (
    <View style={styles.screen}>
      <View style={styles.brandHeader}>
        <Image
          source={require("../../../assets/images/missionminded-fulltextlogo.png")}
          style={styles.brandLogo}
          contentFit="cover"
          accessibilityLabel="MissionMinded logo"
        />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <View style={styles.inspirationSection}>
            {missionaries.length === 0 && (
              <View style={styles.emptyIntro}>
                <Text style={styles.emptyTitle}>Who are you supporting?</Text>
                <Text style={styles.emptyCaption}>
                  Add a missionary to start their countdown. If family already added them, search their name or 8-digit code.
                </Text>
              </View>
            )}
            <View style={styles.cardGrid}>
              {missionaries.map((missionary) => (
                <InspirationCard
                  key={missionary.id}
                  name={missionary.name}
                  image={getBundledImage(missionary)}
                  missionary={missionary}
                  now={now}
                />
              ))}
              {/* Faded example photos with a "+", so there's always room to add someone. */}
              {Array.from({ length: getPlaceholderCount(missionaries.length) }, (_, index) => {
                const card = inspirationCards[(missionaries.length + index) % inspirationCards.length];
                const label = missionaries.length === 0 && index === 0 ? "Add a missionary" : "Add another missionary";
                return <AddMissionaryCard key={`add-${card.id}`} image={card.image} label={label} />;
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const textShadow = {
  textShadowColor: "rgba(10, 50, 85, 0.45)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
} as const;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brandSurface,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: 0,
    paddingBottom: spacing.xxl,
  },
  content: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    gap: spacing.xl,
  },
  brandHeader: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 40,
    marginBottom: spacing.xl,
  },
  brandLogo: {
    width: "95%",
    aspectRatio: 8,
  },
  inspirationSection: {
    gap: spacing.lg,
  },
  cardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  card: {
    flexGrow: 1,
    flexBasis: 280,
    minWidth: 260,
    height: 190,
    overflow: "hidden",
    borderRadius: 20,
    backgroundColor: colors.navy,
  },
  cardPressed: { opacity: 0.88 },
  emptyIntro: { gap: spacing.xs },
  emptyTitle: { color: colors.navy, fontSize: 22, fontWeight: "700" },
  emptyCaption: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  addCard: {
    backgroundColor: "#E3ECF6",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(10, 50, 85, 0.25)",
  },
  addCardImage: { opacity: 0.22 },
  addCardContent: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  addCardPlus: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
    backgroundColor: colors.white,
    shadowColor: colors.navy,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  addCardPlusBarH: { position: "absolute", width: 22, height: 2.5, borderRadius: 2, backgroundColor: colors.navy },
  addCardPlusBarV: { position: "absolute", width: 2.5, height: 22, borderRadius: 2, backgroundColor: colors.navy },
  addCardLabel: { color: colors.navy, fontSize: 14, fontWeight: "700", letterSpacing: 0.3 },
  cardUnavailable: { opacity: 0.7 },
  cardImage: {
    borderRadius: 20,
  },
  photoFallback: {
    ...StyleSheet.absoluteFill,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: spacing.xxl * 2,
    backgroundColor: colors.brandBlue,
  },
  fallbackLogo: { width: 96, height: 96, opacity: 0.18 },
  cardOverlay: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.lg,
  },
  // Name and countdown stack at the bottom, lining up with the buttons.
  countdownColumn: { flex: 1, minWidth: 0, justifyContent: "flex-end" },
  countdownNumber: {
    color: colors.white,
    // ScopeOne's glyphs need ~1.38x their size in line height (ascent 0.928 + descent 0.455 em);
    // anything tighter clips the top of the digits. Digits have no descenders, so the negative
    // margin pulls the caption back up into that empty space.
    fontSize: 84,
    lineHeight: 116,
    marginBottom: -20,
    fontWeight: "300",
    letterSpacing: -1,
    opacity: 0.95,
    ...textShadow,
  },
  // "Elder Taylor" above the countdown. The number's tall line box adds space under it, so no gap needed.
  cardNameWrap: { marginBottom: -8 },
  cardName: {
    color: colors.white,
    fontSize: 20,
    letterSpacing: 0.4,
    ...textShadow,
  },
  cardNameOverlay: {
    position: "absolute",
    top: 0,
    left: 0.7,
    right: -0.7,
    textShadowColor: "transparent",
  },
  countdownNumberCompact: { fontSize: 64, lineHeight: 88, marginBottom: -15 },
  // ScopeOne leaves ~0.45em of empty descender space under the text; the negative margin
  // lets the caption's letters, not that empty space, line up with the bottom of the buttons.
  countdownCaption: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", marginBottom: -6 },
  countdownUnit: {
    color: colors.white,
    fontSize: 22,
    letterSpacing: 1,
    ...textShadow,
  },
  countdownUnitCompact: { fontSize: 16 },
  countdownTarget: {
    color: colors.white,
    fontSize: 24,
    fontStyle: "italic",
    fontWeight: "700",
    // Capitalized to match "DAYS UNTIL", e.g. "DAYS UNTIL HOME".
    textTransform: "uppercase",
    // Italic letters lean past their box; without this the single-line clip cuts off the last letter.
    paddingRight: 6,
    ...textShadow,
  },
  countdownTargetCompact: { fontSize: 18, flexShrink: 1 },
  // Brand-blue pills stacked on the right edge.
  cardActions: { justifyContent: "flex-end", alignItems: "flex-end", gap: 6 },
  actionButton: {
    minWidth: 84,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.brandBlue,
  },
  actionPressed: { opacity: 0.75 },
  actionText: { color: colors.white, fontSize: 11, fontWeight: "700", letterSpacing: 0.3 },
});
