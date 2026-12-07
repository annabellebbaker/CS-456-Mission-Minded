import { useRef, useState } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { AppText as Text, AppTextFontProvider, AppTextInput as TextInput } from '@/components/app-text';
import { MissionaryPicker } from '@/components/missionary-picker';
import { PREVIEW_USER_ID, useAuth } from '@/data/auth';
import { PHOTO_TOO_LARGE, PHOTO_UPLOAD_FAILED, useMissionaries } from '@/data/missionaries';
import { PhotoImage, pickerBase64Option } from '@/data/photo-store';
import { MAX_UPDATE_PHOTOS, type MissionaryUpdate, type MissionaryUpdateComment, type MissionaryDetails } from '@/data/repository';
import { colors, spacing } from '@/theme/colors';

function formatDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
type UpdatePeriod = 'today' | 'week' | 'month' | 'year';

const updatePeriods: { id: UpdatePeriod; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'year', label: 'This year' },
];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function matchesPeriod(value: string, period: UpdatePeriod, now = new Date()) {
  if (period === 'today') return value === dateKey(now);
  if (period === 'month') return value.slice(0, 7) === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (period === 'year') return value.slice(0, 4) === String(now.getFullYear());
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  return value >= dateKey(weekStart) && value <= dateKey(now);
}

function PeriodCarousel({ value, onChange }: { value: UpdatePeriod; onChange: (period: UpdatePeriod) => void }) {
  return (
    <ScrollView style={styles.periodCarousel} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.periodRow}>
      {updatePeriods.map((period) => (
        <Pressable
          key={period.id}
          accessibilityRole="button"
          accessibilityState={{ selected: value === period.id }}
          onPress={() => onChange(period.id)}
          style={({ pressed }) => [styles.periodButton, pressed && styles.pressed]}>
          <Text style={[styles.periodText, value === period.id && styles.periodTextSelected]}>{period.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function CalendarPickerModal({ value, onSelect, onClose }: { value: string; onSelect: (date: string) => void; onClose: () => void }) {
  const [month, setMonth] = useState(() => {
    const [year, monthNumber] = value.split('-').map(Number);
    return new Date(year, monthNumber - 1, 1);
  });
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((firstWeekday + dayCount) / 7) * 7;
  const days = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth(), index - firstWeekday + 1);
    return { date, inMonth: date.getMonth() === month.getMonth() };
  });

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={styles.calendarBackdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close calendar" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.calendarModal}>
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
              <View key={day} style={styles.calendarCell}><Text style={styles.calendarWeekday}>{day}</Text></View>
            ))}
            {days.map(({ date, inMonth }) => {
              const key = dateKey(date);
              const selected = key === value;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                  accessibilityState={{ selected }}
                  onPress={() => onSelect(key)}
                  style={[styles.calendarCell, styles.calendarDay, !inMonth && styles.calendarDayOutside, selected && styles.calendarDaySelected]}>
                  <Text style={[styles.calendarDayText, !inMonth && styles.calendarDayOutsideText, selected && styles.calendarDaySelectedText]}>{date.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.calendarCloseButton}>
            <Text style={styles.calendarCloseText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function cleanAuthorName(author: string) {
  return author.replace(/\s*\([^)]*\)\s*$/, '').trim() || author;
}

function authorInitials(author: string) {
  const names = cleanAuthorName(author).split(/\s+/).filter(Boolean);
  if (!names.length) return '?';
  return names.length > 1
    ? `${names[0][0]}${names[names.length - 1][0]}`.toUpperCase()
    : names[0].slice(0, 2).toUpperCase();
}

function UpdateAuthor({ author, authorId, missionary }: { author: string; authorId?: string; missionary: MissionaryDetails }) {
  const { user } = useAuth();
  const cleanName = cleanAuthorName(author);
  const normalizedName = cleanName.replace(/\s+/g, ' ').toLocaleLowerCase();
  const matchesCurrentProfile = !!user && (
    authorId
      ? authorId === user.id
      : normalizedName === user.name.replace(/\s+/g, ' ').trim().toLocaleLowerCase()
        || (user.id === PREVIEW_USER_ID && normalizedName === 'you')
  );
  const displayName = matchesCurrentProfile ? user.name : cleanName;

  return (
    <View style={styles.authorRow}>
      <View style={styles.authorAvatar} accessibilityElementsHidden>
        {matchesCurrentProfile && user.profilePhotoUrl ? (
          <PhotoImage url={user.profilePhotoUrl} contentFit="cover" style={styles.authorAvatarImage} />
        ) : (
          <Text style={styles.authorInitials}>{authorInitials(displayName)}</Text>
        )}
      </View>
      <View style={styles.authorDetails}>
        <Text style={styles.authorName}>{displayName}</Text>
        <Text style={styles.authorRelationship}>{missionary.shortName}&apos;s {missionary.relationship.toLowerCase()}</Text>
      </View>
    </View>
  );
}

/** Swipeable photo strip with a page indicator. One photo shows full width. */
function PhotoGallery({ images, label }: { images: NonNullable<MissionaryUpdate['images']>; label: string }) {
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(Math.min(windowWidth - spacing.lg * 4, 448));
  const [page, setPage] = useState(0);
  const strip = useRef<ScrollViewInstance | null>(null);

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(images.length - 1, next));
    strip.current?.scrollTo({ x: target * width, animated: true });
    setPage(target);
  };

  if (images.length === 1) {
    return <PhotoImage accessibilityLabel={`${label} photo`} url={images[0].url} style={styles.entryImage} />;
  }

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.gallery}>
      <ScrollView
        ref={strip}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1)))}>
        {images.map((image, index) => (
          <PhotoImage
            key={image.url}
            accessibilityLabel={`${label} photo ${index + 1} of ${images.length}`}
            url={image.url}
            style={[styles.entryImage, { width }]}
          />
        ))}
      </ScrollView>
      {page > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous photo"
          hitSlop={8}
          onPress={() => goTo(page - 1)}
          style={({ pressed }) => [styles.arrowButton, styles.arrowLeft, pressed && styles.pressed]}>
          <View style={[styles.chevron, styles.chevronLeft]} />
        </Pressable>
      )}
      {page < images.length - 1 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next photo"
          hitSlop={8}
          onPress={() => goTo(page + 1)}
          style={({ pressed }) => [styles.arrowButton, styles.arrowRight, pressed && styles.pressed]}>
          <View style={[styles.chevron, styles.chevronRight]} />
        </Pressable>
      )}
      <View style={styles.photoCount} pointerEvents="none">
        <Text style={styles.photoCountText}>{page + 1}/{images.length}</Text>
      </View>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {images.map((image, index) => (
          <View key={image.url} style={[styles.dot, index === page && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

function UpdateCard({
  update,
  liked,
  canEdit,
  onLike,
  onOpen,
  onEdit,
  missionary,
}: {
  update: MissionaryUpdate;
  liked: boolean;
  canEdit: boolean;
  onLike: () => void;
  onOpen: () => void;
  onEdit: () => void;
  missionary: MissionaryDetails;
}) {
  const [captionLineCount, setCaptionLineCount] = useState<number | null>(null);
  const { width: screenWidth } = useWindowDimensions();
  const captionWidth = Math.min(screenWidth - spacing.lg * 2, 480);
  const estimatedCharactersPerLine = Math.max(24, Math.floor(captionWidth / 7.5));
  const estimatedLineCount = Math.ceil(update.body.length / estimatedCharactersPerLine);
  const hasLongCaption = captionLineCount === null ? estimatedLineCount >= 3 : captionLineCount >= 3;

  return (
    <View style={styles.entryCard}>
      <View style={styles.entryHeader}>
        <View style={styles.entryHeaderAuthor}>
          <UpdateAuthor author={update.author} authorId={update.authorId} missionary={missionary} />
        </View>
        {canEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit post"
            hitSlop={8}
            onPress={onEdit}
            style={({ pressed }) => [styles.editPostButton, pressed && styles.pressed]}>
            <SymbolView name={{ ios: 'square.and.pencil', android: 'edit', web: 'edit' }} tintColor="#8A939D" size={19} />
          </Pressable>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open post${update.title ? `: ${update.title}` : ''}`} onPress={onOpen} style={styles.entryPreview}>
        {!!update.title && <Text style={styles.entryTitle}>{update.title}</Text>}
        {!!update.location && (
          <View style={styles.locationRow}>
            <SymbolView name={{ ios: 'mappin', android: 'location_on', web: 'location_on' }} tintColor="#88B0E0" size={17} />
            <Text style={styles.locationText}>{update.location}</Text>
          </View>
        )}
      </Pressable>
      {!!update.images?.length && <PhotoGallery images={update.images} label={update.title || 'Update'} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Open full post" onPress={onOpen}>
        <Text
          style={styles.entryBody}
          numberOfLines={hasLongCaption ? 2 : undefined}
          onTextLayout={(event) => {
            if (captionLineCount === null && !hasLongCaption) setCaptionLineCount(event.nativeEvent.lines.length);
          }}>
          {update.body}
        </Text>
        {hasLongCaption && <Text style={styles.openPostText}>Read post</Text>}
      </Pressable>
      <View style={styles.entryFooter}>
        <View style={styles.engagementRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Unlike post' : 'Like post'} accessibilityState={{ selected: liked }} onPress={onLike} style={({ pressed }) => [styles.engagementButton, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: liked ? 'heart.fill' : 'heart', android: 'favorite', web: 'favorite' }}
              tintColor={liked ? '#D74B5B' : colors.navy}
              size={24}
            />
            <Text style={[styles.engagementText, liked && styles.engagementLiked]}>{update.likedBy?.length ?? 0}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`View ${update.comments?.length ?? 0} comments`} onPress={onOpen} style={({ pressed }) => [styles.engagementButton, pressed && styles.pressed]}>
            <SymbolView name={{ ios: 'bubble.right', android: 'comment', web: 'comment' }} tintColor={colors.navy} size={24} />
            <Text style={styles.engagementText}>{update.comments?.length ?? 0}</Text>
          </Pressable>
        </View>
        <Text style={styles.entryDate}>{formatDate(update.date)}</Text>
      </View>
    </View>
  );
}

/** Any supporter can post an update. */
function Composer({ missionary, update, onClose }: { missionary: MissionaryDetails; update?: MissionaryUpdate; onClose: () => void }) {
  const { addUpdate, updateUpdate, deleteUpdate } = useMissionaries();
  const { user } = useAuth();
  const [title, setTitle] = useState(update?.title ?? '');
  const [location, setLocation] = useState(update?.location ?? '');
  const [date, setDate] = useState(update?.date ?? dateKey(new Date()));
  const [body, setBody] = useState(update?.body ?? '');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const remaining = MAX_UPDATE_PHOTOS - photos.length;

  const pickPhotos = async () => {
    setError('');
    setPickingPhoto(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: remaining,
        quality: pickerBase64Option ? 0.5 : 0.8,
        base64: pickerBase64Option,
      });
      if (result.canceled) return;
      const tooLarge = result.assets.filter((asset) => asset.fileSize && asset.fileSize > MAX_PHOTO_BYTES);
      const accepted = result.assets
        .filter((asset) => !tooLarge.includes(asset))
        .filter((asset) => !photos.some((existing) => existing.uri === asset.uri));
      const next = [...photos, ...accepted].slice(0, MAX_UPDATE_PHOTOS);
      setPhotos(next);
      if (tooLarge.length) {
        setError(`${tooLarge.length === 1 ? 'One photo was' : `${tooLarge.length} photos were`} over 10 MB and skipped.`);
      } else if (photos.length + accepted.length > MAX_UPDATE_PHOTOS) {
        setError(`Updates can hold up to ${MAX_UPDATE_PHOTOS} photos.`);
      }
    } catch {
      setError('Could not open your photos. Please try again.');
    } finally {
      setPickingPhoto(false);
    }
  };

  const removePhoto = (uri: string) => setPhotos((current) => current.filter((item) => item.uri !== uri));

  const removePost = async () => {
    if (!update) return;
    setSaving(true);
    setError('');
    try {
      await deleteUpdate(missionary.id, update.id);
      onClose();
    } catch {
      setError('Could not delete this post. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const post = async () => {
    if (!body.trim()) {
      setError('Add a caption before posting.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (update) {
        await updateUpdate(missionary.id, update.id, { title, body, location, date });
      } else {
        await addUpdate(missionary.id, {
          title,
          body,
          location,
          date,
          photos: photos.map((item) => ({ uri: item.uri, mimeType: item.mimeType, base64: item.base64 })),
        });
      }
      setTitle('');
      setLocation('');
      setBody('');
      setPhotos([]);
      onClose();
    } catch (postError) {
      const code = postError instanceof Error ? postError.message : '';
      setError(
        code === PHOTO_TOO_LARGE
          ? 'One of the photos is too large. Try a smaller photo or a screenshot of it.'
          : code === PHOTO_UPLOAD_FAILED
            ? "A photo couldn't be saved, so the update wasn't posted. Try again."
            : `Could not ${update ? 'save' : 'post'} this update. Check your connection and try again.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.composer}>
      <UpdateAuthor
        author={update?.author ?? user?.name ?? 'You'}
        authorId={update?.authorId ?? (!update ? user?.id : undefined)}
        missionary={missionary}
      />
      <Text style={styles.composerTitle}>{update ? 'Edit post' : 'New post'}</Text>
      <TextInput
        accessibilityLabel="Update title"
        value={title}
        onChangeText={setTitle}
        placeholder="Title (optional)"
        placeholderTextColor="#6F7C88"
        style={styles.input}
      />
      <Text style={styles.dateFieldLabel}>Post date</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose post date. Selected ${formatDate(date)}`}
        accessibilityState={{ expanded: datePickerOpen }}
        onPress={() => setDatePickerOpen(true)}
        style={({ pressed }) => [styles.datePickerButton, pressed && styles.pressed]}>
        <Text style={styles.datePickerText}>{formatDate(date)}</Text>
        <SymbolView name={{ ios: 'calendar', android: 'event', web: 'calendar_today' }} tintColor={colors.navy} size={19} />
      </Pressable>
      <View style={styles.locationInputRow}>
        <SymbolView name={{ ios: 'mappin', android: 'location_on', web: 'location_on' }} tintColor="#88B0E0" size={19} />
        <TextInput
          accessibilityLabel="Post location (optional)"
          value={location}
          onChangeText={setLocation}
          placeholder="Add a location (optional)"
          placeholderTextColor="#88B0E0"
          style={styles.locationInput}
        />
      </View>
      <TextInput
        accessibilityLabel="Caption"
        autoFocus={!update}
        multiline
        value={body}
        onChangeText={setBody}
        placeholder={`Write a caption about ${missionary.firstName}...`}
        placeholderTextColor="#6F7C88"
        style={[styles.input, styles.bodyInput]}
      />
      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
          {photos.map((item, index) => (
            <View key={item.uri} style={styles.thumbWrap}>
              <Image
                accessibilityLabel={`Selected photo ${index + 1} of ${photos.length}`}
                source={{ uri: item.uri }}
                style={styles.thumb}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
                disabled={saving}
                hitSlop={8}
                onPress={() => removePhoto(item.uri)}
                style={({ pressed }) => [styles.thumbRemove, pressed && styles.pressed]}>
                <Text style={styles.thumbRemoveText}>×</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
      {!update && remaining > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint={`You can attach up to ${MAX_UPDATE_PHOTOS} photos.`}
          disabled={pickingPhoto || saving}
          onPress={() => void pickPhotos()}
          style={({ pressed }) => [styles.addPhotoButton, pressed && styles.pressed, (pickingPhoto || saving) && styles.disabled]}>
          <Text style={styles.addPhotoButtonText}>
            {pickingPhoto
              ? 'Opening photos...'
              : photos.length
                ? `+ Add more photos (${photos.length}/${MAX_UPDATE_PHOTOS})`
                : '+ Add photos'}
          </Text>
        </Pressable>
      )}
      {!!error && <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}
      <View style={styles.composerActions}>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void post()}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}>
          <Text style={styles.primaryButtonText}>
            {saving ? (update ? 'Saving…' : photos.length ? `Uploading ${photos.length} photo${photos.length === 1 ? '' : 's'}…` : 'Posting…') : update ? 'Save changes' : 'Post update'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => {
            onClose();
            setTitle('');
            setBody('');
            setPhotos([]);
            setError('');
          }}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, saving && styles.disabled]}>
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </Pressable>
        {update && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete post"
            disabled={saving}
            hitSlop={6}
            onPress={() => void removePost()}
            style={({ pressed }) => [styles.deletePostButton, pressed && styles.pressed, saving && styles.disabled]}>
            <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor="#8A939D" size={20} />
          </Pressable>
        )}
      </View>
      {datePickerOpen && (
        <CalendarPickerModal
          value={date}
          onSelect={(nextDate) => {
            setDate(nextDate);
            setDatePickerOpen(false);
          }}
          onClose={() => setDatePickerOpen(false)}
        />
      )}
    </View>
  );
}

export default function UpdatesScreen() {
  const { missionaries, getById, selectedId, toggleUpdateLike, addUpdateComment } = useMissionaries();
  const { user } = useAuth();
  const missionary = getById(selectedId) ?? missionaries[0];
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
  const [period, setPeriod] = useState<UpdatePeriod>('today');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeUpdateId, setActiveUpdateId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentSaving, setCommentSaving] = useState(false);
  const scrollView = useRef<ScrollViewInstance | null>(null);

  if (!missionary) {
    return (
      <AppTextFontProvider fontFamily="DM Sans">
        <View style={styles.screen}>
          <ScrollView style={styles.feed} contentContainerStyle={styles.scrollContent}>
            <View style={styles.content}>
              <Text style={styles.pageTitle}>Updates</Text>
              <Text style={styles.caption}>Add a missionary to see their updates.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/add-missionary')} style={styles.dashedButton}>
                <Text style={styles.dashedButtonText}>+ Add a Missionary</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </AppTextFontProvider>
    );
  }

  const allUpdates = [...missionary.updates].sort((a, b) => b.date.localeCompare(a.date));
  const searchTerm = searchQuery.trim().toLowerCase();
  const updates = allUpdates.filter((update) => {
    if (!matchesPeriod(update.date, period)) return false;
    if (!searchTerm) return true;
    return [update.title, update.body, update.author].some((value) => value.toLowerCase().includes(searchTerm));
  });
  const activeUpdate = allUpdates.find((update) => update.id === activeUpdateId) ?? null;
  const isOwnUpdate = (update: MissionaryUpdate) => {
    if (!user) return false;
    if (update.authorId) return update.authorId === user.id;
    const author = cleanAuthorName(update.author).toLocaleLowerCase();
    return author === cleanAuthorName(user.name).toLocaleLowerCase() || (user.id === PREVIEW_USER_ID && author === 'you');
  };
  const closeComposer = () => {
    setComposerOpen(false);
    setEditingUpdateId(null);
  };
  const periodLabel = updatePeriods.find((item) => item.id === period)?.label.toLowerCase() ?? 'today';

  const postComment = async () => {
    if (!activeUpdate || !commentDraft.trim()) return;
    setCommentSaving(true);
    setCommentError('');
    try {
      await addUpdateComment(missionary.id, activeUpdate.id, commentDraft);
      setCommentDraft('');
    } catch {
      setCommentError('Could not add your comment. Please try again.');
    } finally {
      setCommentSaving(false);
    }
  };

  const toggleLike = (updateId: string) => {
    void toggleUpdateLike(missionary.id, updateId).catch(() => {
      console.warn('Could not update this like. Please try again.');
    });
  };

  return (
    <AppTextFontProvider fontFamily="DM Sans">
    <View style={styles.screen}>
      <ScrollView
        ref={scrollView}
        style={styles.feed}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.pageTitle}>Updates</Text>
          <View style={styles.missionarySearchRow}>
            <View style={styles.missionaryPickerSlot}>
              <MissionaryPicker style={styles.missionaryTabsScroll} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={searchOpen ? 'Close update search' : 'Search updates'}
              accessibilityState={{ expanded: searchOpen }}
              onPress={() => {
                setSearchOpen((open) => !open);
                if (searchOpen) setSearchQuery('');
              }}
              style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}>
              <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor="#8A939D" size={21} />
            </Pressable>
          </View>
          {searchOpen && (
            <View style={styles.searchField}>
              <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor="#8A939D" size={18} />
              <TextInput
                accessibilityLabel="Search update posts"
                autoCapitalize="none"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search posts, areas, companions..."
                placeholderTextColor="#6F7C88"
                style={styles.searchInput}
              />
            </View>
          )}
          <PeriodCarousel value={period} onChange={setPeriod} />

          {composerOpen && !editingUpdateId && (
            <Composer key={`${missionary.id}:new`} missionary={missionary} onClose={closeComposer} />
          )}

          {updates.length === 0 ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{searchTerm ? 'No matching posts.' : `No updates ${periodLabel}.`}</Text>
              <Text style={styles.emptyHint}>{searchTerm ? 'Try another search or time range.' : 'Choose another time range or post an update.'}</Text>
            </View>
          ) : (
            updates.map((update) => editingUpdateId === update.id ? (
              <Composer
                key={`${missionary.id}:${update.id}`}
                missionary={missionary}
                update={update}
                onClose={closeComposer}
              />
            ) : (
              <UpdateCard
                key={update.id}
                update={update}
                liked={!!user && (update.likedBy ?? []).includes(user.id)}
                canEdit={isOwnUpdate(update)}
                missionary={missionary}
                onLike={() => toggleLike(update.id)}
                onEdit={() => {
                  setActiveUpdateId(null);
                  setEditingUpdateId(update.id);
                  setComposerOpen(true);
                }}
                onOpen={() => {
                  setActiveUpdateId(update.id);
                  setCommentError('');
                }}
              />
            ))
          )}
        </View>
      </ScrollView>
      {!composerOpen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Create an update about ${missionary.firstName}`}
          onPress={() => {
            scrollView.current?.scrollTo({ y: 0, animated: true });
            setEditingUpdateId(null);
            setComposerOpen(true);
          }}
          style={({ pressed }) => [styles.addPostButton, pressed && styles.pressed]}>
          {/* Drawn with two bars so it's exactly centered; the font's "+" glyph sits high. */}
          <View style={styles.plusHorizontal} />
          <View style={styles.plusVertical} />
        </Pressable>
      )}
      <Modal visible={!!activeUpdate} animationType="slide" onRequestClose={() => setActiveUpdateId(null)}>
        {/* Modals render in their own native window, so they need their own provider to get the notch/status bar insets. */}
        <SafeAreaProvider>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.detailKeyboardAvoiding}>
          <SafeAreaView edges={['top', 'bottom']} style={styles.detailModal}>
          <View style={styles.detailModalHeader}>
            <Text style={styles.detailModalTitle}>Post</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close post" onPress={() => setActiveUpdateId(null)} style={styles.closePostButton}>
              <Text style={styles.closePostText}>×</Text>
            </Pressable>
          </View>
          {activeUpdate && (
            <ScrollView style={styles.detailFeed} contentContainerStyle={styles.detailContent} keyboardShouldPersistTaps="handled">
              <View style={styles.detailPost}>
                <UpdateAuthor author={activeUpdate.author} authorId={activeUpdate.authorId} missionary={missionary} />
                {!!activeUpdate.title && <Text style={styles.entryTitle}>{activeUpdate.title}</Text>}
                {!!activeUpdate.location && (
                  <View style={styles.locationRow}>
                    <SymbolView name={{ ios: 'mappin', android: 'location_on', web: 'location_on' }} tintColor="#88B0E0" size={17} />
                    <Text style={styles.locationText}>{activeUpdate.location}</Text>
                  </View>
                )}
                {!!activeUpdate.images?.length && <PhotoGallery images={activeUpdate.images} label={activeUpdate.title || 'Update'} />}
                <Text style={styles.entryBody}>{activeUpdate.body}</Text>
                <View style={styles.entryFooter}>
                  <View style={styles.engagementRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={(activeUpdate.likedBy ?? []).includes(user?.id ?? '') ? 'Unlike post' : 'Like post'}
                    onPress={() => toggleLike(activeUpdate.id)}
                    style={({ pressed }) => [styles.engagementButton, pressed && styles.pressed]}>
                    <SymbolView
                      name={{ ios: (activeUpdate.likedBy ?? []).includes(user?.id ?? '') ? 'heart.fill' : 'heart', android: 'favorite', web: 'favorite' }}
                      tintColor={(activeUpdate.likedBy ?? []).includes(user?.id ?? '') ? '#D74B5B' : colors.navy}
                      size={24}
                    />
                    <Text style={styles.engagementText}>{activeUpdate.likedBy?.length ?? 0}</Text>
                  </Pressable>
                  <View style={styles.engagementButton}>
                    <SymbolView name={{ ios: 'bubble.right', android: 'comment', web: 'comment' }} tintColor={colors.navy} size={24} />
                    <Text style={styles.engagementText}>{activeUpdate.comments?.length ?? 0}</Text>
                  </View>
                  </View>
                  <Text style={styles.entryDate}>{formatDate(activeUpdate.date)}</Text>
                </View>
              </View>
              <View style={styles.commentsSection}>
                <Text style={styles.commentsTitle}>Comments ({activeUpdate.comments?.length ?? 0})</Text>
                {(activeUpdate.comments ?? []).length === 0 ? (
                  <Text style={styles.emptyHint}>Be the first to comment.</Text>
                ) : (
                  activeUpdate.comments?.map((comment) => <CommentItem key={comment.id} comment={comment} />)
                )}
              </View>
            </ScrollView>
          )}
          {activeUpdate && (
            <View style={styles.commentComposer}>
              <View style={styles.commentInputRow}>
                <TextInput
                  accessibilityLabel="Write a comment"
                  value={commentDraft}
                  onChangeText={setCommentDraft}
                  placeholder="Write a comment..."
                  placeholderTextColor="#6F7C88"
                  style={styles.commentInput}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={!commentDraft.trim() || commentSaving}
                  onPress={() => void postComment()}
                  style={({ pressed }) => [styles.sendCommentButton, pressed && styles.pressed, (!commentDraft.trim() || commentSaving) && styles.disabled]}>
                  <Text style={styles.sendCommentText}>{commentSaving ? '...' : 'Send'}</Text>
                </Pressable>
              </View>
              {!!commentError && <Text accessibilityRole="alert" style={styles.errorText}>{commentError}</Text>}
            </View>
          )}
          </SafeAreaView>
        </KeyboardAvoidingView>
        </SafeAreaProvider>
      </Modal>
    </View>
    </AppTextFontProvider>
  );
}

function CommentItem({ comment }: { comment: MissionaryUpdateComment }) {
  const timestamp = new Date(comment.createdAt);
  const when = Number.isNaN(timestamp.getTime()) ? '' : timestamp.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <View style={styles.commentItem}>
      <View style={styles.commentMeta}>
        <Text style={styles.commentAuthor}>{comment.author}</Text>
        {!!when && <Text style={styles.commentDate}>{when}</Text>}
      </View>
      <Text style={styles.commentBody}>{comment.body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  feed: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl + 64 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md },
  pageTitle: { color: colors.navy, fontFamily: 'Bowlby One', fontSize: 30, fontWeight: '400', textTransform: 'uppercase' },
  periodCarousel: { minHeight: 44, flexGrow: 0, borderRadius: 10, backgroundColor: colors.white },
  periodRow: { minHeight: 44, alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.md },
  periodButton: { minHeight: 36, justifyContent: 'center' },
  periodText: { color: colors.textSecondary, fontSize: 14, fontWeight: '500' },
  periodTextSelected: { color: colors.brandBlue, fontWeight: '700' },
  missionarySearchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  missionaryPickerSlot: { flex: 1, minWidth: 0 },
  missionaryTabsScroll: { flex: 1 },
  searchButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  searchField: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 10, backgroundColor: '#F5F8FB' },
  searchInput: { flex: 1, minHeight: 42, paddingVertical: spacing.xs, color: colors.text, fontSize: 14 },
  caption: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  entryCard: { gap: spacing.sm, paddingVertical: spacing.md, borderWidth: 0, borderRadius: 0, backgroundColor: colors.white },
  entryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  // On iOS/Android the author row otherwise grows to the full width and pushes the edit button off the card.
  entryHeaderAuthor: { flex: 1, minWidth: 0 },
  editPostButton: { width: 36, height: 36, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  authorDetails: { flex: 1, gap: 0 },
  authorAvatar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#E2ECF7' },
  authorAvatarImage: { width: '100%', height: '100%', borderRadius: 24 },
  authorInitials: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  authorName: { color: colors.navy, fontFamily: 'Bowlby One', fontSize: 16, lineHeight: 22, fontWeight: '400', textTransform: 'uppercase' },
  authorRelationship: { color: '#88B0E0', fontSize: 13, lineHeight: 15, fontWeight: '500' },
  entryPreview: { gap: spacing.xs },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  locationText: { color: '#88B0E0', fontSize: 13, fontWeight: '500' },
  entryDate: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  entryTitle: { color: colors.navy, fontSize: 17, fontWeight: '700' },
  entryImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: '#EAF2F8' },
  entryBody: { color: colors.text, fontSize: 15, lineHeight: 22 },
  openPostText: { marginTop: 2, color: colors.brandBlue, fontSize: 13, fontWeight: '600' },
  entryFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  engagementRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  engagementButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5 },
  engagementText: { color: colors.navy, fontSize: 13, fontWeight: '600' },
  engagementLiked: { color: '#D74B5B' },
  composer: { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 16, backgroundColor: '#F5F9FC' },
  composerTitle: { color: colors.navy, fontSize: 17, fontWeight: '700' },
  dateFieldLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  datePickerButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.white },
  datePickerText: { color: colors.text, fontSize: 14 },
  calendarBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(10, 24, 38, 0.48)' },
  calendarModal: { width: '100%', maxWidth: 360, gap: spacing.md, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.white, elevation: 8 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calendarNav: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#F0F4F7' },
  calendarNavText: { color: colors.navy, fontSize: 25, lineHeight: 28 },
  calendarTitle: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  calendarWeekday: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  calendarDay: { borderRadius: 20 },
  calendarDayOutside: { opacity: 0.38 },
  calendarDaySelected: { backgroundColor: colors.brandBlue },
  calendarDayText: { color: colors.navy, fontSize: 14 },
  calendarDayOutsideText: { color: colors.textSecondary },
  calendarDaySelectedText: { color: colors.white, fontWeight: '700' },
  calendarCloseButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#F0F4F7' },
  calendarCloseText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 46,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    color: colors.text,
    fontSize: 14,
    backgroundColor: colors.white,
  },
  locationInputRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.white },
  locationInput: { flex: 1, minHeight: 44, paddingVertical: spacing.sm, color: '#88B0E0', fontSize: 14 },
  bodyInput: { minHeight: 110, textAlignVertical: 'top' },
  gallery: { position: 'relative', borderRadius: 10, overflow: 'hidden' },
  photoCount: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 50, 85, 0.72)',
  },
  photoCountText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  arrowButton: {
    position: 'absolute',
    // Centered on the photo (the dots row sits below it).
    top: '50%',
    marginTop: -26,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
  },
  arrowLeft: { left: spacing.sm },
  arrowRight: { right: spacing.sm },
  // A rotated corner makes a chevron that stays centered regardless of font.
  chevron: { width: 10, height: 10, borderColor: colors.navy, borderTopWidth: 2.5, borderLeftWidth: 2.5 },
  chevronLeft: { marginLeft: 4, transform: [{ rotate: '-45deg' }] },
  chevronRight: { marginRight: 4, transform: [{ rotate: '135deg' }] },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C9D6E3' },
  dotActive: { width: 16, backgroundColor: colors.brandBlue },
  thumbRow: { gap: spacing.sm, paddingTop: spacing.xs, paddingRight: spacing.xs },
  thumbWrap: { position: 'relative' },
  thumb: { width: 84, height: 84, borderRadius: 10, backgroundColor: '#EAF2F8' },
  thumbRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 12,
    backgroundColor: colors.brandBlue,
  },
  thumbRemoveText: { color: colors.white, fontSize: 15, fontWeight: '700', lineHeight: 17 },
  addPhotoButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.white },
  addPhotoButtonText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  composerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  primaryButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.navy },
  primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  secondaryButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 9 },
  secondaryButtonText: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  deletePostButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  errorText: { color: '#A12626', fontSize: 13 },
  disabled: { opacity: 0.6 },
  notice: { gap: spacing.xs, padding: spacing.lg, borderRadius: 12, backgroundColor: '#F0F6FB' },
  noticeText: { color: colors.navy, fontSize: 14, textAlign: 'center' },
  emptyHint: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  detailModal: { flex: 1, backgroundColor: colors.white },
  detailKeyboardAvoiding: { flex: 1 },
  detailModalHeader: { minHeight: 56, marginTop: Platform.OS === 'web' ? 0 : spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#D6DEE6' },
  detailModalTitle: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  closePostButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#F0F4F7' },
  closePostText: { color: colors.navy, fontSize: 24, lineHeight: 27 },
  detailFeed: { flex: 1 },
  detailContent: { gap: spacing.lg, width: '100%', maxWidth: 480, alignSelf: 'center', padding: spacing.lg, paddingBottom: spacing.xl },
  detailPost: { gap: spacing.sm },
  commentsSection: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: '#D6DEE6' },
  commentsTitle: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  commentItem: { gap: 3, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: '#E9EEF3' },
  commentMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  commentAuthor: { color: colors.navy, fontSize: 13, fontWeight: '700' },
  commentDate: { color: colors.textSecondary, fontSize: 11 },
  commentBody: { color: colors.text, fontSize: 14, lineHeight: 20 },
  commentComposer: { gap: spacing.xs, padding: spacing.md, paddingBottom: spacing.xl, borderTopWidth: 1, borderTopColor: '#D6DEE6', backgroundColor: colors.white },
  commentInputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  commentInput: { flex: 1, minHeight: 42, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: '#D6DEE6', borderRadius: 21, color: colors.text, fontSize: 14, backgroundColor: '#F5F8FB' },
  sendCommentButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: 20, backgroundColor: colors.navy },
  sendCommentText: { color: colors.white, fontSize: 13, fontWeight: '700' },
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
  addPostButton: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.navy,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    zIndex: 10,
  },
  plusHorizontal: { position: 'absolute', width: 22, height: 2.5, borderRadius: 2, backgroundColor: colors.white },
  plusVertical: { position: 'absolute', width: 2.5, height: 22, borderRadius: 2, backgroundColor: colors.white },
  pressed: { opacity: 0.78 },
});
