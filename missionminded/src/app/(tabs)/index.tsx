import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Polygon } from "react-native-svg";

import { AppText as Text } from "@/components/app-text";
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
  const names = [
    missionary.name,
    `${missionary.title} ${missionary.firstName} ${missionary.lastName}`,
  ].map(normalizeMissionaryName);
  return inspirationCards.find((card) =>
    names.includes(normalizeMissionaryName(card.missionaryName)),
  )?.image;
}

/** Big day count over the photo, like "21 DAYS UNTIL home". */
function Countdown({
  missionary,
  now,
}: {
  missionary: MissionaryDetails;
  now: Date;
}) {
  // Phones get smaller type so the number and caption fit inside the 190px card.
  const compact = useWindowDimensions().width < 500;
  const target = getNextMilestone(missionary, now);
  if (!target) return null;
  const { days } = getCountdownParts(target.date, now);

  return (
    <View
      accessible
      accessibilityLabel={`${days} ${days === 1 ? "day" : "days"} until ${target.label} for ${missionary.name}`}
    >
      <Text
        style={[
          styles.countdownNumber,
          compact && styles.countdownNumberCompact,
        ]}
      >
        {days}
      </Text>
      <View style={styles.countdownCaption}>
        <Text
          style={[styles.countdownUnit, compact && styles.countdownUnitCompact]}
        >
          {days === 1 ? "DAY" : "DAYS"} UNTIL{" "}
        </Text>
        <Text
          style={[
            styles.countdownTarget,
            compact && styles.countdownTargetCompact,
          ]}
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
const detailsIcon: ActionIconName = {
  ios: "globe.americas.fill",
  android: "public",
  web: "public",
};
const updatesIcon: ActionIconName = {
  ios: "book.closed.fill",
  android: "menu_book",
  web: "menu_book",
};

function ActionButton({
  label,
  accessibilityLabel,
  icon,
  onPress,
}: {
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
      style={({ pressed }) => [
        styles.actionButton,
        pressed && styles.actionPressed,
      ]}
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
  const { setSelectedId, toggleFavorite } = useMissionaries();
  const isFavorite = missionary?.isFavorite === true;
  // An uploaded photo wins over the bundled one.
  const uploadedUri = usePhotoUri(missionary?.photoUrl);
  const image = uploadedUri
    ? { uri: uploadedUri }
    : missionary?.photoUrl
      ? undefined
      : bundledImage;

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
            router.push({
              pathname: "/missionary/[id]",
              params: { id: missionary.id },
            });
          }
        }}
        style={({ pressed }) => [
          StyleSheet.absoluteFill,
          pressed && styles.cardPressed,
        ]}
      >
        {image ? (
          <Image
            source={image}
            style={[StyleSheet.absoluteFill, styles.cardImage]}
            contentFit="cover"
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
          <View style={styles.countdownColumn} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite
                  ? `Remove ${missionary.name} from favorites`
                  : `Favorite ${missionary.name}`
              }
              accessibilityState={{ selected: isFavorite }}
              hitSlop={8}
              onPress={() =>
                void toggleFavorite(missionary.id).catch((error) => {
                  console.warn("Could not update missionary favorite.", error);
                })
              }
              style={({ pressed }) => [
                styles.favoriteButton,
                pressed && styles.actionPressed,
              ]}
            >
              <Svg
                width={18}
                height={18}
                viewBox="0 0 100 100"
              >
                <Polygon
                  points="50,5 61,37 95,37 68,57 78,91 50,71 22,91 32,57 5,37 39,37"
                  fill={isFavorite ? colors.white : "transparent"}
                  stroke={colors.white}
                  strokeWidth={9}
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
            <View pointerEvents="none">
              <Countdown missionary={missionary} now={now} />
            </View>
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

/** Add shortcut to the form, shown even when no missionaries have been added yet. */
function AddMissionaryCard({ label }: { label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push("/add-missionary")}
      style={({ pressed }) => [
        styles.card,
        styles.addCard,
        pressed && styles.cardPressed,
      ]}
    >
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
                  Add a missionary to start their countdown. If family already
                  added them, search their name or 8-digit code.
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
              {/* Add shortcuts, so there's always room to add someone. */}
              {Array.from(
                { length: getPlaceholderCount(missionaries.length) },
                (_, index) => {
                  const card =
                    inspirationCards[
                      (missionaries.length + index) % inspirationCards.length
                    ];
                  const label =
                    missionaries.length === 0 && index === 0
                      ? "Add a missionary"
                      : "Add another missionary";
                  return (
                    <AddMissionaryCard key={`add-${card.id}`} label={label} />
                  );
                },
              )}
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
    backgroundColor: "rgba(136, 176, 224, 0.4)",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(10, 50, 85, 0.25)",
  },
  addCardContent: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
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
  addCardPlusBarH: {
    position: "absolute",
    width: 22,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.navy,
  },
  addCardPlusBarV: {
    position: "absolute",
    width: 2.5,
    height: 22,
    borderRadius: 2,
    backgroundColor: colors.navy,
  },
  addCardLabel: {
    color: colors.navy,
    fontFamily: "DM Sans",
    fontSize: 14,
    fontWeight: "500",
    letterSpacing: 0.3,
  },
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
  countdownColumn: {
    position: "relative",
    flex: 1,
    minWidth: 0,
    justifyContent: "flex-start",
  },
  favoriteButton: {
    position: "absolute",
    top: -6,
    left: 0,
    zIndex: 1,
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "rgba(10, 50, 85, 0.35)",
  },
  countdownNumber: {
    color: colors.white,
    fontFamily: "DM Sans",
    fontSize: 84,
    lineHeight: 116,
    marginBottom: -20,
    fontWeight: "900",
    letterSpacing: -1,
    opacity: 0.95,
    ...textShadow,
  },
  countdownNumberCompact: {
    fontFamily: "DM Sans ExtraBold",
    fontSize: 64,
    lineHeight: 88,
    marginBottom: -15,
    fontWeight: "400",
  },
  countdownCaption: { flexDirection: "column", alignItems: "flex-start" },
  countdownUnit: {
    color: colors.white,
    fontFamily: "DM Sans",
    fontSize: 22,
    fontWeight: "500",
    letterSpacing: 1,
    ...textShadow,
  },
  countdownUnitCompact: { fontSize: 18, fontWeight: "700" },
  countdownTarget: {
    color: colors.white,
    fontFamily: "Damion",
    fontSize: 36,
    fontWeight: "400",
    marginTop: -10,
    // Italic letters lean past their box; without this the single-line clip cuts off the last letter.
    paddingRight: 6,
    ...textShadow,
  },
  countdownTargetCompact: {
    fontSize: 24,
    flexShrink: 1,
    marginTop: 0,
  },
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
  actionText: {
    color: colors.white,
    fontFamily: "DM Sans",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
