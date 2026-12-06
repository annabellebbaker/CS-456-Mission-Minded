import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputProps,
} from "react-native";

import {
  AppText as Text,
  AppTextFontProvider,
  AppTextInput as TextInput,
} from "@/components/app-text";
import { PREVIEW_USER_ID, useAuth } from "@/data/auth";
import {
  formatMissionaryCode,
  looksLikeCode,
  parseMissionaryCode,
  searchMissionaryDirectory,
  type DirectoryEntry,
} from "@/data/missionary-code";
import {
  getBundledMissionCatalog,
  loadMissionCatalog,
  type MissionCatalogEntry,
} from "@/data/mission-catalog";
import {
  DATABASE_TIMEOUT,
  PHOTO_TOO_LARGE,
  PHOTO_UPLOAD_FAILED,
  useMissionaries,
} from "@/data/missionaries";
import { pickerBase64Option } from "@/data/photo-store";
import { colors, spacing } from "@/theme/colors";

const titles = ["Elder", "Sister"] as const;
const relationships = ["Parent", "Sibling", "Friend", "Relative"] as const;
const missionLengths = ["18 months", "24 months", "Other"] as const;
const durationUnits = ["days", "months"] as const;

type MissionLengthChoice = (typeof missionLengths)[number];
type DurationUnit = (typeof durationUnits)[number];
type DatePickerTarget = "assigned" | "mtc";
type FieldErrorKey =
  | "title"
  | "firstName"
  | "lastName"
  | "relationship"
  | "missionName"
  | "assignedDate"
  | "mtcDate"
  | "missionLength"
  | "otherDuration"
  | "otherUnit"
  | "coverPhoto"
  | "profilePhoto";

const eighteenMonthDayEquivalents = new Set([540, 546, 547, 548, 549, 550]);
const twentyFourMonthDayEquivalents = new Set([720, 730, 731]);

function duplicatedStandardMissionLength(
  duration: number,
  unit: DurationUnit | "",
): 18 | 24 | undefined {
  if (unit === "months" && duration === 18) return 18;
  if (unit === "months" && duration === 24) return 24;
  if (unit === "days" && eighteenMonthDayEquivalents.has(duration)) return 18;
  if (unit === "days" && twentyFourMonthDayEquivalents.has(duration)) return 24;
  return undefined;
}

// Default field error codes/messages. Edit these values to match the final product copy.
const errorMessages: Record<
  | FieldErrorKey
  | "assignedDateInvalid"
  | "mtcDateInvalid"
  | "save"
  | "otherDuration18"
  | "otherDuration24",
  string
> = {
  title: "AM001: Choose Elder or Sister.",
  firstName: "AM002: Enter the missionary’s first name.",
  lastName: "AM003: Enter the missionary’s last name.",
  relationship: "AM004: Enter your relationship to the missionary.",
  missionName: "AM005: Select or enter a mission.",
  assignedDate: "Choose the mission call received date.",
  assignedDateInvalid: "Choose a valid date.",
  mtcDate: "AM006: Enter the MTC report date.",
  missionLength: "AM007: Choose a mission length.",
  otherDuration: "AM008: Enter a positive whole number for the custom length.",
  otherDuration18: "Choose 18 months",
  otherDuration24: "Choose 24 months",
  otherUnit: "AM009: Choose days or months.",
  coverPhoto: "Upload a missionary cover photo.",
  profilePhoto: "Upload a missionary profile picture.",
  mtcDateInvalid: "AM010: Use a real date in MM / DD / YYYY format.",
  save: "AM011: Could not save. Check your connection and try again.",
};

/** Reads "MM / DD / YYYY" (spaces optional). Returns null for blank, undefined for invalid. */
function parseDate(text: string): Date | null | undefined {
  if (!text.trim()) return null;
  const match = text
    .replace(/\s/g, "")
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return undefined;
  const [, month, day, year] = match.map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : undefined;
}

function CalendarPicker({
  calendarMonth,
  selectedDate,
  onMonthChange,
  onSelectDate,
}: {
  calendarMonth: Date;
  selectedDate: Date;
  onMonthChange: (month: Date) => void;
  onSelectDate: (date: Date) => void;
}) {
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(year, month, index - firstWeekday + 1);
      return { date, inMonth: date.getMonth() === month };
    }).slice(0, Math.ceil((firstWeekday + daysInMonth) / 7) * 7);
  }, [calendarMonth]);

  return (
    <View style={styles.webCalendar}>
      <View style={styles.webCalendarHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous year"
          onPress={() =>
            onMonthChange(
              new Date(
                calendarMonth.getFullYear() - 1,
                calendarMonth.getMonth(),
                1,
              ),
            )
          }
          style={({ pressed }) => [
            styles.calendarNavButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.calendarNavText}>«</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() =>
            onMonthChange(
              new Date(
                calendarMonth.getFullYear(),
                calendarMonth.getMonth() - 1,
                1,
              ),
            )
          }
          style={({ pressed }) => [
            styles.calendarNavButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.calendarNavText}>‹</Text>
        </Pressable>
        <Text style={styles.calendarMonthTitle}>
          {calendarMonth.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() =>
            onMonthChange(
              new Date(
                calendarMonth.getFullYear(),
                calendarMonth.getMonth() + 1,
                1,
              ),
            )
          }
          style={({ pressed }) => [
            styles.calendarNavButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.calendarNavText}>›</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next year"
          onPress={() =>
            onMonthChange(
              new Date(
                calendarMonth.getFullYear() + 1,
                calendarMonth.getMonth(),
                1,
              ),
            )
          }
          style={({ pressed }) => [
            styles.calendarNavButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.calendarNavText}>»</Text>
        </Pressable>
      </View>
      <View style={styles.calendarGrid}>
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <View key={day} style={styles.calendarWeekday}>
            <Text style={styles.calendarWeekdayText}>{day}</Text>
          </View>
        ))}
        {calendarDays.map(({ date, inMonth }) => {
          const selected = date.toDateString() === selectedDate.toDateString();
          return (
            <Pressable
              key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              accessibilityState={{ selected }}
              onPress={() => onSelectDate(date)}
              style={({ pressed }) => [
                styles.calendarDay,
                !inMonth && styles.calendarDayOutside,
                selected && styles.calendarDaySelected,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.calendarDayText,
                  !inMonth && styles.calendarDayOutsideText,
                  selected && styles.calendarDaySelectedText,
                ]}
              >
                {date.getDate()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Field({
  label,
  hint,
  error,
  ...inputProps
}: { label: string; hint?: string; error?: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#6F7C88"
        style={styles.textInput}
        {...inputProps}
      />
      {hint && <Text style={styles.hint}>{hint}</Text>}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

function DropdownField({
  label,
  value,
  placeholder,
  options,
  error,
  onSelect,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: readonly string[];
  error?: string;
  onSelect: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={({ pressed }) => [styles.dropdown, pressed && styles.pressed]}
      >
        <Text
          style={[styles.dropdownText, !value && styles.dropdownPlaceholder]}
        >
          {value || placeholder}
        </Text>
        <View
          accessibilityElementsHidden
          style={[
            styles.dropdownChevron,
            expanded && styles.dropdownChevronExpanded,
          ]}
        />
      </Pressable>
      {expanded && (
        <View style={styles.dropdownOptions}>
          {options.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: option === value }}
              onPress={() => {
                onSelect(option);
                setExpanded(false);
              }}
              style={({ pressed }) => [
                styles.dropdownOption,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.dropdownOptionText,
                  option === value && styles.dropdownOptionTextSelected,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

function phaseCaption(entry: DirectoryEntry) {
  if (entry.phase === "mtc") return "At the MTC";
  if (entry.phase === "serving")
    return entry.area ? `Serving in ${entry.area}` : "Serving";
  if (entry.phase === "home") return "Home from the mission";
  return "Preparing to serve";
}

/** Search box at the top of the form: find someone already on MissionMinded by name or code. */
function FindMissionary({
  followedCodes,
  onSelect,
}: {
  followedCodes: Set<string>;
  onSelect: (entry: DirectoryEntry) => void;
}) {
  const { user } = useAuth();
  const isPreview = user?.id === PREVIEW_USER_ID;
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<DirectoryEntry[]>([]);
  const [status, setStatus] = useState<"idle" | "searching" | "done" | "error">(
    "idle",
  );

  const typingCode = looksLikeCode(search);
  const fullCode = parseMissionaryCode(search);
  const ready = typingCode ? Boolean(fullCode) : search.trim().length >= 2;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    // Wait for a pause in typing before searching.
    const timer = setTimeout(() => {
      setStatus("searching");
      searchMissionaryDirectory(search, isPreview)
        .then((found) => {
          if (!active) return;
          setResults(found);
          setStatus("done");
        })
        .catch(() => {
          if (active) setStatus("error");
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isPreview, ready, search]);

  const visibleResults = ready ? results : [];

  return (
    <View style={styles.findCard}>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Find a missionary</Text>
        <Text style={styles.hint}>
          Enter their 8-digit code first to find a missionary someone in your
          family has already added. You can also search by name.
        </Text>
      </View>
      <TextInput
        accessibilityLabel="Search by name or missionary code"
        value={search}
        onChangeText={(value) => {
          // Format digits as 0000-0000 while typing a code.
          setSearch(looksLikeCode(value) ? formatMissionaryCode(value) : value);
          setStatus("idle");
        }}
        placeholder="Missionary code: 0000-0000"
        placeholderTextColor="#6F7C88"
        keyboardType="number-pad"
        maxLength={9}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="search"
        style={styles.codeSearchInput}
      />
      {typingCode && !fullCode && (
        <Text style={styles.hint}>Codes are 8 digits, like 1234-5678.</Text>
      )}
      {ready && status === "searching" && (
        <View style={styles.findStatusRow}>
          <ActivityIndicator size="small" color={colors.navy} />
          <Text style={styles.hint}>Searching…</Text>
        </View>
      )}
      {ready && status === "error" && (
        <Text accessibilityRole="alert" style={styles.error}>
          Couldn&apos;t search right now. Check your connection, or fill in the
          form below.
        </Text>
      )}
      {ready && status === "done" && visibleResults.length === 0 && (
        <Text style={styles.hint}>
          {fullCode
            ? `No missionary has the code ${formatMissionaryCode(fullCode)}.`
            : "No missionaries found."}{" "}
          You can add them below.
        </Text>
      )}
      {visibleResults.length > 0 && status !== "searching" && (
        <View accessibilityRole="list" style={styles.findResults}>
          {visibleResults.map((entry) => {
            const following = followedCodes.has(entry.code);
            return (
              <Pressable
                key={entry.code}
                accessibilityRole="button"
                accessibilityLabel={`${entry.name}, ${entry.missionName}${following ? ", already on your list" : ""}`}
                accessibilityState={{ disabled: following }}
                disabled={following}
                onPress={() => {
                  onSelect(entry);
                  setSearch("");
                  setResults([]);
                  setStatus("idle");
                }}
                style={({ pressed }) => [
                  styles.findResult,
                  pressed && styles.pressed,
                  following && styles.disabled,
                ]}
              >
                {entry.demoPhoto ? (
                  <Image
                    source={entry.demoPhoto}
                    contentFit="cover"
                    style={styles.findAvatar}
                  />
                ) : (
                  <View style={[styles.findAvatar, styles.findAvatarFallback]}>
                    <Text style={styles.findAvatarText}>
                      {entry.firstName.charAt(0)}
                      {entry.lastName.charAt(0)}
                    </Text>
                  </View>
                )}
                <View style={styles.findResultCopy}>
                  <Text style={styles.missionSuggestionName} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <Text
                    style={styles.missionSuggestionRegion}
                    numberOfLines={1}
                  >
                    {entry.missionName} · {phaseCaption(entry)}
                  </Text>
                </View>
                <View style={styles.findResultMeta}>
                  {entry.isDemo && <Text style={styles.demoBadge}>DEMO</Text>}
                  <Text style={styles.findResultAction}>
                    {following ? "Added" : "Add"}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

export default function AddMissionaryScreen() {
  const { id: editIdParam } = useLocalSearchParams<{ id?: string }>();
  const editId = Array.isArray(editIdParam) ? editIdParam[0] : editIdParam;
  const {
    addMissionary,
    updateMissionary,
    getById,
    setSelectedId,
    missionaries,
  } = useMissionaries();
  const followedCodes = useMemo(
    () =>
      new Set(
        missionaries.flatMap((missionary) =>
          missionary.code ? [missionary.code] : [],
        ),
      ),
    [missionaries],
  );
  /** The existing missionary picked in "Find a missionary", if any. */
  const [linkedEntry, setLinkedEntry] = useState<DirectoryEntry | null>(null);
  const [formExpanded, setFormExpanded] = useState(false);
  const missionaryToEdit = editId ? getById(editId) : undefined;
  const initialAssignedMoment =
    missionaryToEdit?.moments.find((moment) => moment.id === "core-assigned") ??
    missionaryToEdit?.moments.find(
      (moment) =>
        moment.phase === "assigned" &&
        /mission call received|assigned/i.test(moment.title),
    );
  const parsedInitialAssignedDate = parseDate(
    initialAssignedMoment?.when ?? "",
  );
  const initialAssignedDateInput =
    parsedInitialAssignedDate instanceof Date
      ? `${String(parsedInitialAssignedDate.getMonth() + 1).padStart(2, "0")}/${String(parsedInitialAssignedDate.getDate()).padStart(2, "0")}/${parsedInitialAssignedDate.getFullYear()}`
      : "";
  const initialMtcDate =
    missionaryToEdit?.moments.find((moment) => moment.phase === "mtc")?.when ??
    "";
  const parsedInitialMtcDate = new Date(initialMtcDate);
  const initialMtcDateInput = Number.isNaN(parsedInitialMtcDate.getTime())
    ? ""
    : `${String(parsedInitialMtcDate.getMonth() + 1).padStart(2, "0")}/${String(parsedInitialMtcDate.getDate()).padStart(2, "0")}/${parsedInitialMtcDate.getFullYear()}`;
  const savedLength = missionaryToEdit?.missionLength ?? "";
  const savedLengthIsStandard = missionLengths.includes(
    savedLength as MissionLengthChoice,
  );
  // "18 months" and "24 months" also match the custom pattern, so only treat other lengths as custom.
  const initialLengthMatch = savedLengthIsStandard
    ? null
    : /^(\d+)\s+(days|months)$/i.exec(savedLength);
  const [title, setTitle] = useState(missionaryToEdit?.title ?? "");
  const [firstName, setFirstName] = useState(missionaryToEdit?.firstName ?? "");
  const [lastName, setLastName] = useState(missionaryToEdit?.lastName ?? "");
  const [relationship, setRelationship] = useState(
    relationships.includes(
      missionaryToEdit?.relationship as (typeof relationships)[number],
    )
      ? (missionaryToEdit?.relationship ?? "")
      : "",
  );
  const [missionName, setMissionName] = useState(
    missionaryToEdit?.missionName ?? "",
  );
  const [selectedMissionId, setSelectedMissionId] = useState(
    missionaryToEdit?.missionId ?? "",
  );
  const [assignedDate, setAssignedDate] = useState(initialAssignedDateInput);
  const [mtcDate, setMtcDate] = useState(initialMtcDateInput);
  const [pickerDate, setPickerDate] = useState(() => {
    const parsed = parseDate(initialMtcDateInput);
    return parsed instanceof Date ? parsed : new Date();
  });
  const [datePickerTarget, setDatePickerTarget] =
    useState<DatePickerTarget | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(pickerDate.getFullYear(), pickerDate.getMonth(), 1),
  );
  const [missionLength, setMissionLength] = useState<MissionLengthChoice | "">(
    savedLengthIsStandard
      ? (savedLength as MissionLengthChoice)
      : initialLengthMatch
        ? "Other"
        : "",
  );
  const [otherDuration, setOtherDuration] = useState(
    initialLengthMatch?.[1] ?? "",
  );
  const [otherUnit, setOtherUnit] = useState<DurationUnit | "">(
    (initialLengthMatch?.[2].toLowerCase() as DurationUnit | undefined) ?? "",
  );
  const [missionOptions, setMissionOptions] = useState<MissionCatalogEntry[]>(
    getBundledMissionCatalog,
  );
  const [missionCatalogLoading, setMissionCatalogLoading] = useState(true);
  const [missionCatalogError, setMissionCatalogError] = useState(false);
  const [missionInputFocused, setMissionInputFocused] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldErrorKey, string>>>(
    {},
  );
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const savedDetails = missionaryToEdit?.missionDetails;
  const [companion, setCompanion] = useState(savedDetails?.companion ?? "");
  const [area, setArea] = useState(savedDetails?.area ?? "");
  const [leaders, setLeaders] = useState(savedDetails?.leaders ?? "");
  const [office, setOffice] = useState(savedDetails?.office ?? "");
  /** undefined = keep the saved photo, null = remove it, an asset = upload this one. */
  const [photo, setPhoto] = useState<
    ImagePicker.ImagePickerAsset | null | undefined
  >(undefined);
  const [profilePhoto, setProfilePhoto] = useState<
    ImagePicker.ImagePickerAsset | null | undefined
  >(undefined);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [coverPhotoError, setCoverPhotoError] = useState("");
  const [profilePhotoError, setProfilePhotoError] = useState("");
  const clearErrors = (...keys: FieldErrorKey[]) => {
    setErrors((current) => {
      const next = { ...current };
      keys.forEach((key) => delete next[key]);
      return next;
    });
  };

  const pickPhoto = async (kind: "cover" | "profile") => {
    const setPickerError =
      kind === "cover" ? setCoverPhotoError : setProfilePhotoError;
    const setSelectedPhoto = kind === "cover" ? setPhoto : setProfilePhoto;
    const errorKey = kind === "cover" ? "coverPhoto" : "profilePhoto";
    setPickerError("");
    setPickingPhoto(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: kind === "cover" ? [3, 2] : [1, 1],
        quality: pickerBase64Option ? 0.5 : 0.8,
        base64: pickerBase64Option,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 10 * 1024 * 1024) {
        setPickerError("Choose a photo smaller than 10 MB.");
        return;
      }
      setSelectedPhoto(asset);
      clearErrors(errorKey);
    } catch {
      setPickerError("Could not open your photos. Please try again.");
    } finally {
      setPickingPhoto(false);
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/");
  const openDatePicker = (target: DatePickerTarget) => {
    if (datePickerTarget === target) {
      setDatePickerTarget(null);
      return;
    }
    const currentValue = target === "assigned" ? assignedDate : mtcDate;
    const parsed = parseDate(currentValue);
    const selected = parsed instanceof Date ? parsed : new Date();
    setPickerDate(selected);
    setCalendarMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    setDatePickerTarget(target);
  };
  const selectPickerDate = (date: Date) => {
    const formatted = `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
    setPickerDate(date);
    if (datePickerTarget === "assigned") {
      setAssignedDate(formatted);
      clearErrors("assignedDate");
    } else if (datePickerTarget === "mtc") {
      setMtcDate(formatted);
      clearErrors("mtcDate");
    }
    setDatePickerTarget(null);
  };

  /** Fills the form from a missionary found by name or code. The supporter only picks their relationship. */
  const fillFromDirectory = (entry: DirectoryEntry | null) => {
    setLinkedEntry(entry);
    if (entry) setFormExpanded(true);
    setTitle(entry?.title ?? "");
    setFirstName(entry?.firstName ?? "");
    setLastName(entry?.lastName ?? "");
    setMissionName(entry?.missionName ?? "");
    setSelectedMissionId(entry?.missionId ?? "");
    setAssignedDate(entry?.assignedDate ?? "");
    setMtcDate(entry?.mtcDate ?? "");
    const mtc = parseDate(entry?.mtcDate ?? "");
    if (mtc) setPickerDate(mtc);
    const length = entry?.missionLength ?? "";
    const custom = /^(\d+)\s+(days|months)$/i.exec(length);
    if (missionLengths.includes(length as MissionLengthChoice)) {
      setMissionLength(length as MissionLengthChoice);
      setOtherDuration("");
      setOtherUnit("");
    } else if (custom) {
      setMissionLength("Other");
      setOtherDuration(custom[1]);
      setOtherUnit(custom[2].toLowerCase() as DurationUnit);
    } else {
      setMissionLength("");
    }
    setCompanion(entry?.companion ?? "");
    setArea(entry?.area ?? "");
    setErrors({});
    setSaveError("");
  };

  useEffect(() => {
    let active = true;
    void loadMissionCatalog()
      .then((entries) => {
        if (active) setMissionOptions(entries);
      })
      .catch(() => {
        if (active) setMissionCatalogError(true);
      })
      .finally(() => {
        if (active) setMissionCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const matchingMissions = useMemo(() => {
    const normalize = (value: string) =>
      value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLocaleLowerCase();
    const search = normalize(missionName.trim());
    if (search.length < 2) return [];
    return missionOptions
      .filter((mission) => normalize(mission.name).includes(search))
      .sort((a, b) => {
        const aStartsWithSearch = normalize(a.name).startsWith(search);
        const bStartsWithSearch = normalize(b.name).startsWith(search);
        if (aStartsWithSearch !== bStartsWithSearch)
          return aStartsWithSearch ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 8);
  }, [missionName, missionOptions]);

  const save = async () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {};
    if (!title) nextErrors.title = errorMessages.title;
    if (!firstName.trim()) nextErrors.firstName = errorMessages.firstName;
    if (!lastName.trim()) nextErrors.lastName = errorMessages.lastName;
    if (!relationship.trim())
      nextErrors.relationship = errorMessages.relationship;
    if (!missionName.trim()) nextErrors.missionName = errorMessages.missionName;

    const parsedAssignedDate = parseDate(assignedDate);
    if (!assignedDate.trim())
      nextErrors.assignedDate = errorMessages.assignedDate;
    else if (!parsedAssignedDate)
      nextErrors.assignedDate = errorMessages.assignedDateInvalid;

    const parsedDate = parseDate(mtcDate);
    if (!mtcDate.trim()) nextErrors.mtcDate = errorMessages.mtcDate;
    else if (!parsedDate) nextErrors.mtcDate = errorMessages.mtcDateInvalid;

    if (!missionLength) nextErrors.missionLength = errorMessages.missionLength;
    if (!(photo || (photo === undefined && missionaryToEdit?.photoUrl))) {
      nextErrors.coverPhoto = errorMessages.coverPhoto;
    }
    if (
      !(
        profilePhoto ||
        (profilePhoto === undefined && missionaryToEdit?.profilePhotoUrl)
      )
    ) {
      nextErrors.profilePhoto = errorMessages.profilePhoto;
    }
    if (missionLength === "Other") {
      const duration = Number(otherDuration);
      if (!Number.isInteger(duration) || duration <= 0)
        nextErrors.otherDuration = errorMessages.otherDuration;
      if (!otherUnit) nextErrors.otherUnit = errorMessages.otherUnit;
    }

    setErrors(nextErrors);
    setSaveError("");
    if (
      Object.keys(nextErrors).length > 0 ||
      !parsedDate ||
      !parsedAssignedDate
    ) {
      return;
    }

    // A custom length that equals a standard one (like 18 months or 547 days) is saved as the standard choice.
    const duplicateLength =
      missionLength === "Other"
        ? duplicatedStandardMissionLength(Number(otherDuration), otherUnit)
        : undefined;
    const normalizedMissionLength = duplicateLength
      ? `${duplicateLength} months`
      : missionLength === "Other"
        ? `${Number(otherDuration)} ${otherUnit}`
        : missionLength;

    setSaving(true);
    try {
      const savedOfficeIsUnchanged =
        savedDetails?.office === (office.trim() || null);
      const form = {
        title: title as "Elder" | "Sister",
        firstName,
        lastName,
        relationship,
        missionName,
        missionId: selectedMissionId,
        assignedDate: parsedAssignedDate,
        mtcDate: parsedDate,
        missionLength: normalizedMissionLength,
        missionDetails: {
          companion: companion.trim() || null,
          companionSince: savedDetails?.companionSince ?? null,
          area: area.trim() || null,
          areaSince: savedDetails?.areaSince ?? null,
          leaders: leaders.trim() || null,
          office: office.trim() || null,
          officeStreet: savedOfficeIsUnchanged
            ? (savedDetails?.officeStreet ?? null)
            : null,
          officeCity: savedOfficeIsUnchanged
            ? (savedDetails?.officeCity ?? null)
            : null,
          officeRegion: savedOfficeIsUnchanged
            ? (savedDetails?.officeRegion ?? null)
            : null,
          officePostalCode: savedOfficeIsUnchanged
            ? (savedDetails?.officePostalCode ?? null)
            : null,
          officeCountry: savedOfficeIsUnchanged
            ? (savedDetails?.officeCountry ?? null)
            : null,
          // Not editable in the form; keep anything already saved.
          phone: savedDetails?.phone ?? null,
          email: savedDetails?.email ?? null,
          missionaryEmail: savedDetails?.missionaryEmail ?? null,
        },
        ...(photo !== undefined
          ? {
              photo: photo
                ? {
                    uri: photo.uri,
                    mimeType: photo.mimeType,
                    base64: photo.base64,
                  }
                : null,
            }
          : {}),
        ...(profilePhoto !== undefined
          ? {
              profilePhoto: profilePhoto
                ? {
                    uri: profilePhoto.uri,
                    mimeType: profilePhoto.mimeType,
                    base64: profilePhoto.base64,
                  }
                : null,
            }
          : {}),
        ...(!editId && linkedEntry ? { linkedCode: linkedEntry.code } : {}),
      };
      if (editId) {
        await updateMissionary(editId, form);
        setSelectedId(editId);
      } else {
        const missionary = await addMissionary(form);
        setSelectedId(missionary.id);
      }
      // Land on the Missionary tab (mission details) with this missionary selected.
      router.replace("/missionary");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setSaveError(
        code === PHOTO_TOO_LARGE
          ? "That photo is too large to save. Choose a smaller photo and try again."
          : code === PHOTO_UPLOAD_FAILED
            ? "A photo couldn't be saved, so nothing was saved. Try again with the selected photos."
            : code === DATABASE_TIMEOUT
              ? "Couldn't reach the database. Check your connection and try again."
              : errorMessages.save,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppTextFontProvider fontFamily="DM Sans">
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Pressable
            accessibilityRole="button"
            onPress={goBack}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>

          <View style={styles.heading}>
            <Text style={styles.pageTitle}>
              {editId ? "Edit missionary details" : "Add a Missionary"}
            </Text>
            <Text style={styles.mutedText}>
              {editId
                ? "All fields marked with * are required."
                : "Look up a missionary to see if they are already added."}
            </Text>
          </View>

          {!editId && !linkedEntry && (
            <FindMissionary
              followedCodes={followedCodes}
              onSelect={fillFromDirectory}
            />
          )}

          {!editId && !linkedEntry && (
            <View style={styles.optionDivider}>
              <View style={styles.optionDividerLine} />
              <Text style={styles.optionDividerText}>OR</Text>
              <View style={styles.optionDividerLine} />
            </View>
          )}

          <View style={!editId ? styles.formShell : undefined}>
            {!editId && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add a New Missionary form"
                accessibilityState={{ expanded: formExpanded }}
                onPress={() => setFormExpanded((expanded) => !expanded)}
                style={({ pressed }) => [
                  styles.formToggle,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.formToggleTitle}>Add a New Missionary</Text>
                <View
                  accessibilityElementsHidden
                  style={[
                    styles.dropdownChevron,
                    formExpanded && styles.dropdownChevronExpanded,
                  ]}
                />
              </Pressable>
            )}

            {!editId && linkedEntry && (
              <View style={styles.linkedBanner}>
                <View style={styles.findResultCopy}>
                  <Text style={styles.label}>Adding {linkedEntry.name}</Text>
                  <Text style={styles.hint}>
                    Code {formatMissionaryCode(linkedEntry.code)}. We filled in
                    what we know. Choose your relationship, then add them.
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Not them, clear and search again"
                  onPress={() => fillFromDirectory(null)}
                  style={({ pressed }) => [
                    styles.linkedClear,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.photoButtonText}>Not them?</Text>
                </Pressable>
              </View>
            )}

            {(editId || formExpanded) && (
              <View style={editId ? styles.card : styles.formBody}>
                <View style={styles.photoField}>
                  <Text style={styles.label}>Missionary Profile Picture</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      profilePhoto || missionaryToEdit?.profilePhotoUrl
                        ? "Change missionary profile picture"
                        : "Upload missionary profile picture"
                    }
                    disabled={pickingPhoto || saving}
                    onPress={() => void pickPhoto("profile")}
                    style={({ pressed }) => [
                      styles.photoButton,
                      pressed && styles.pressed,
                      (pickingPhoto || saving) && styles.disabled,
                    ]}
                  >
                    <Text style={styles.photoButtonText}>
                      {pickingPhoto
                        ? "Opening photos..."
                        : profilePhoto || missionaryToEdit?.profilePhotoUrl
                          ? "Change photo"
                          : "Upload photo"}
                    </Text>
                  </Pressable>
                  {!!(
                    profilePhoto ||
                    (profilePhoto === undefined &&
                      missionaryToEdit?.profilePhotoUrl)
                  ) && <Text style={styles.hint}>Profile picture added</Text>}
                  {!!errors.profilePhoto && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {errors.profilePhoto}
                    </Text>
                  )}
                  {!!profilePhotoError && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {profilePhotoError}
                    </Text>
                  )}
                </View>
                <View style={styles.photoField}>
                  <Text style={styles.label}>Missionary Cover Photo</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      photo || missionaryToEdit?.photoUrl
                        ? "Change missionary cover photo"
                        : "Upload missionary cover photo"
                    }
                    disabled={pickingPhoto || saving}
                    onPress={() => void pickPhoto("cover")}
                    style={({ pressed }) => [
                      styles.photoButton,
                      pressed && styles.pressed,
                      (pickingPhoto || saving) && styles.disabled,
                    ]}
                  >
                    <Text style={styles.photoButtonText}>
                      {pickingPhoto
                        ? "Opening photos..."
                        : photo || missionaryToEdit?.photoUrl
                          ? "Change photo"
                          : "Upload photo"}
                    </Text>
                  </Pressable>
                  {!!(
                    photo ||
                    (photo === undefined && missionaryToEdit?.photoUrl)
                  ) && <Text style={styles.hint}>Cover photo added</Text>}
                  {!!errors.coverPhoto && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {errors.coverPhoto}
                    </Text>
                  )}
                  {!!coverPhotoError && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {coverPhotoError}
                    </Text>
                  )}
                  <Text style={styles.hint}>
                    Shown on the home page with their countdown.
                  </Text>
                </View>
                <DropdownField
                  label="Title *"
                  value={title}
                  placeholder="Choose Elder or Sister"
                  options={titles}
                  error={errors.title}
                  onSelect={(value) => {
                    setTitle(value);
                    clearErrors("title");
                  }}
                />
                <Field
                  label="First name *"
                  value={firstName}
                  onChangeText={(value) => {
                    setFirstName(value);
                    clearErrors("firstName");
                  }}
                  placeholder="e.g. Sam"
                  autoCapitalize="words"
                  error={errors.firstName}
                />
                <Field
                  label="Last name *"
                  value={lastName}
                  onChangeText={(value) => {
                    setLastName(value);
                    clearErrors("lastName");
                  }}
                  placeholder="e.g. Rivera"
                  autoCapitalize="words"
                  error={errors.lastName}
                />
                <DropdownField
                  label="Your relationship *"
                  value={relationship}
                  placeholder="Choose your relationship"
                  options={relationships}
                  error={errors.relationship}
                  onSelect={(value) => {
                    setRelationship(value);
                    clearErrors("relationship");
                  }}
                />
                <Field
                  label="Mission name *"
                  value={missionName}
                  onFocus={() => setMissionInputFocused(true)}
                  onChangeText={(value) => {
                    setMissionName(value);
                    setSelectedMissionId("");
                    clearErrors("missionName");
                  }}
                  placeholder="e.g. Japan Tokyo South Mission"
                  hint="Search and select a mission, or enter its name."
                  autoCapitalize="words"
                  error={errors.missionName}
                />
                {missionInputFocused &&
                  missionName.trim().length >= 2 &&
                  matchingMissions.length > 0 && (
                    <View
                      accessibilityRole="list"
                      style={styles.missionSuggestions}
                    >
                      {matchingMissions.map((mission) => (
                        <Pressable
                          key={mission.id}
                          accessibilityRole="button"
                          onPress={() => {
                            setMissionName(mission.name);
                            setSelectedMissionId(mission.id);
                            setMissionInputFocused(false);
                            clearErrors("missionName");
                          }}
                          style={({ pressed }) => [
                            styles.missionSuggestion,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.missionSuggestionName}>
                            {mission.name}
                          </Text>
                          {!!mission.region && (
                            <Text style={styles.missionSuggestionRegion}>
                              {mission.region}
                            </Text>
                          )}
                        </Pressable>
                      ))}
                    </View>
                  )}
                {missionInputFocused &&
                  missionName.trim().length >= 2 &&
                  matchingMissions.length === 0 && (
                    <Text style={styles.hint}>
                      {missionCatalogLoading
                        ? "Loading mission names…"
                        : missionCatalogError
                          ? "Mission names could not load. You can still enter the name manually."
                          : "No matching mission. You can enter the name manually."}
                    </Text>
                  )}
                <View style={styles.field}>
                  <Text style={styles.label}>Mission call received date *</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      assignedDate
                        ? `Choose mission call received date from calendar. Selected ${assignedDate}`
                        : "Choose mission call received date from calendar"
                    }
                    accessibilityState={{
                      expanded: datePickerTarget === "assigned",
                    }}
                    onPress={() => openDatePicker("assigned")}
                    style={({ pressed }) => [
                      styles.datePickerButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dropdownText,
                        !assignedDate && styles.dropdownPlaceholder,
                      ]}
                    >
                      {assignedDate || "Choose a date"}
                    </Text>
                    <View style={styles.calendarIcon}>
                      <View style={styles.calendarIconHeader} />
                    </View>
                  </Pressable>
                  {datePickerTarget === "assigned" && (
                    <CalendarPicker
                      calendarMonth={calendarMonth}
                      selectedDate={pickerDate}
                      onMonthChange={setCalendarMonth}
                      onSelectDate={selectPickerDate}
                    />
                  )}
                  <Text style={styles.hint}>
                    Date they received their mission call.
                  </Text>
                  {!!errors.assignedDate && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {errors.assignedDate}
                    </Text>
                  )}
                </View>
                <View style={styles.field}>
                  <Text style={styles.label}>MTC report date *</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      mtcDate
                        ? `Choose MTC report date from calendar. Selected ${mtcDate}`
                        : "Choose MTC report date from calendar"
                    }
                    accessibilityState={{
                      expanded: datePickerTarget === "mtc",
                    }}
                    onPress={() => openDatePicker("mtc")}
                    style={({ pressed }) => [
                      styles.datePickerButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dropdownText,
                        !mtcDate && styles.dropdownPlaceholder,
                      ]}
                    >
                      {mtcDate || "Choose a date"}
                    </Text>
                    <View style={styles.calendarIcon}>
                      <View style={styles.calendarIconHeader} />
                    </View>
                  </Pressable>
                  {datePickerTarget === "mtc" && (
                    <CalendarPicker
                      calendarMonth={calendarMonth}
                      selectedDate={pickerDate}
                      onMonthChange={setCalendarMonth}
                      onSelectDate={selectPickerDate}
                    />
                  )}
                  {!!errors.mtcDate && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {errors.mtcDate}
                    </Text>
                  )}
                </View>

                <DropdownField
                  label="Mission length *"
                  value={missionLength}
                  placeholder="Choose a mission length"
                  options={missionLengths}
                  error={errors.missionLength}
                  onSelect={(value) => {
                    const selection = value as MissionLengthChoice;
                    setMissionLength(selection);
                    clearErrors("missionLength", "otherDuration", "otherUnit");
                    if (selection !== "Other") {
                      setOtherDuration("");
                      setOtherUnit("");
                    }
                  }}
                />
                {missionLength === "Other" && (
                  <>
                    <Field
                      label="Custom mission length *"
                      value={otherDuration}
                      onChangeText={(value) => {
                        setOtherDuration(value.replace(/[^0-9]/g, ""));
                        clearErrors("otherDuration");
                      }}
                      placeholder="Enter a number"
                      keyboardType="number-pad"
                      error={errors.otherDuration}
                    />
                    <DropdownField
                      label="Custom length format *"
                      value={otherUnit}
                      placeholder="Choose days or months"
                      options={durationUnits}
                      error={errors.otherUnit}
                      onSelect={(value) => {
                        setOtherUnit(value as DurationUnit);
                        clearErrors("otherUnit");
                      }}
                    />
                  </>
                )}

                <View style={styles.sectionDivider} />
                <View style={styles.sectionHeading}>
                  <Text style={styles.sectionTitle}>
                    Mission details (optional)
                  </Text>
                  <Text style={styles.hint}>
                    Fill in what you know. You can come back and add the rest as{" "}
                    {firstName.trim() || "they"} share
                    {firstName.trim() ? "s" : ""} it.
                  </Text>
                </View>
                <View style={styles.fieldRow}>
                  <View style={styles.fieldRowItem}>
                    <Field
                      label="Companion"
                      value={companion}
                      onChangeText={setCompanion}
                      placeholder="Sister Lopez"
                      autoCapitalize="words"
                    />
                  </View>
                  <View style={styles.fieldRowItem}>
                    <Field
                      label="Area"
                      value={area}
                      onChangeText={setArea}
                      placeholder="Wasilla"
                      autoCapitalize="words"
                    />
                  </View>
                </View>
                <Field
                  label="Mission leaders"
                  value={leaders}
                  onChangeText={setLeaders}
                  placeholder="President and Sister Smith"
                  autoCapitalize="words"
                />
                <Field
                  label="Mission office address"
                  value={office}
                  onChangeText={setOffice}
                  placeholder="Street, city"
                />

                {!!saveError && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {saveError}
                  </Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void save()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.pressed,
                    saving && styles.disabled,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    {saving
                      ? "Saving…"
                      : editId
                        ? "Save details"
                        : "Add a Missionary"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </AppTextFontProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  content: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    gap: spacing.md,
  },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
  },
  backText: { color: colors.navy, fontSize: 15, fontWeight: "600" },
  heading: { gap: spacing.xs },
  pageTitle: { color: colors.navy, fontFamily: "Bowlby One", fontSize: 24, fontWeight: "400" },
  mutedText: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  card: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: "#D6DEE6",
    borderRadius: 16,
  },
  formShell: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D6DEE6",
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  formBody: { gap: spacing.lg, padding: spacing.lg },
  photoField: { gap: spacing.sm },
  photoButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  photoButtonText: { color: colors.navy, fontSize: 14, fontWeight: "700" },
  field: { gap: spacing.xs },
  label: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  textInput: {
    minHeight: 46,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    color: colors.text,
    fontSize: 15,
  },
  codeSearchInput: {
    minHeight: 54,
    paddingHorizontal: spacing.md,
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 10,
    backgroundColor: colors.white,
    color: colors.text,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  datePickerButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  webCalendar: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  webCalendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calendarNavButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "#F0F4F7",
  },
  calendarNavText: {
    color: colors.navy,
    fontSize: 21,
    lineHeight: 25,
    fontWeight: "600",
  },
  calendarMonthTitle: { color: colors.navy, fontSize: 14, fontWeight: "700" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarWeekday: {
    width: "14.2857%",
    height: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarWeekdayText: {
    color: "#B8C4D0",
    fontSize: 11,
    fontWeight: "700",
  },
  calendarDay: {
    width: "14.2857%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  calendarDayOutside: { opacity: 0.45 },
  calendarDaySelected: { backgroundColor: colors.navy },
  calendarDayText: { color: colors.text, fontSize: 13 },
  calendarDayOutsideText: { color: colors.textSecondary },
  calendarDaySelectedText: { color: colors.white, fontWeight: "700" },
  calendarIcon: {
    width: 17,
    height: 17,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: colors.navy,
    borderRadius: 3,
  },
  calendarIconHeader: {
    height: 5,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.navy,
    backgroundColor: "#EAF2F8",
  },
  hint: { color: colors.textSecondary, fontSize: 12 },
  sectionDivider: { height: 1, backgroundColor: "#E3E8EE" },
  sectionHeading: { gap: spacing.xs },
  sectionTitle: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  fieldRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  fieldRowItem: { flexGrow: 1, flexBasis: 180 },
  dropdown: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  dropdownText: { color: colors.text, fontSize: 15 },
  dropdownPlaceholder: { color: "#6F7C88" },
  dropdownChevron: {
    width: 9,
    height: 9,
    marginTop: -4,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.navy,
    transform: [{ rotate: "45deg" }],
  },
  dropdownChevronExpanded: { marginTop: 4, transform: [{ rotate: "225deg" }] },
  dropdownOptions: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  dropdownOption: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#E7EBEF",
  },
  dropdownOptionText: { color: colors.text, fontSize: 14 },
  dropdownOptionTextSelected: { color: colors.navy, fontWeight: "700" },
  missionSuggestions: {
    maxHeight: 240,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  missionSuggestion: {
    minHeight: 48,
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: "#E7EBEF",
  },
  missionSuggestionName: {
    color: colors.navy,
    fontSize: 14,
    fontWeight: "600",
  },
  missionSuggestionRegion: { color: colors.textSecondary, fontSize: 11 },
  error: { color: "#B3261E", fontSize: 14 },
  findCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 16,
    backgroundColor: "#EEF4FA",
  },
  formToggle: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.white,
  },
  formToggleTitle: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  optionDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  optionDividerLine: { flex: 1, height: 1, backgroundColor: "#B8C4D0" },
  optionDividerText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  findStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  findResults: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D6DEE6",
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  findResult: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: "#E7EBEF",
  },
  findAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E3ECF6",
  },
  findAvatarFallback: { alignItems: "center", justifyContent: "center" },
  findAvatarText: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  findResultCopy: { flex: 1, minWidth: 0, gap: 2 },
  findResultMeta: { alignItems: "flex-end", gap: 2 },
  findResultAction: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  demoBadge: {
    color: colors.lightBlue,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  linkedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.lightBlue,
    borderRadius: 12,
    backgroundColor: "#EEF4FA",
  },
  linkedClear: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  primaryButton: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.navy,
  },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: "700" },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.6 },
});
