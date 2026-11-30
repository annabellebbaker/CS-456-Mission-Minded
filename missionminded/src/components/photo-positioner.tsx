import { Image, type ImageSource } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, MouseButton, usePanGesture } from 'react-native-gesture-handler';

import { AppText as Text } from '@/components/app-text';
import type { PhotoPosition } from '@/data/repository';
import { colors } from '@/theme/colors';

export const CENTERED_PHOTO: PhotoPosition = { x: 50, y: 50 };

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));

/** expo-image `contentPosition` for a saved position. Centered when there isn't one. */
export function photoContentPosition(position?: PhotoPosition) {
  const { x, y } = position ?? CENTERED_PHOTO;
  return { left: `${x}%`, top: `${y}%` } as const;
}

/**
 * A photo frame the supporter can drag to choose which part of the photo shows.
 * The photo always fills the frame ("cover"); dragging slides the hidden overflow into view.
 */
export function PhotoPositioner({
  source,
  position,
  onChange,
  onDraggingChange,
  style,
}: {
  source: ImageSource | number | string;
  position: PhotoPosition;
  onChange: (position: PhotoPosition) => void;
  /** True while a finger is on the photo, so the parent can pause scrolling. */
  onDraggingChange?: (dragging: boolean) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  // Pan updates arrive faster than re-renders; keep the latest value here.
  const latest = useRef(position);
  useEffect(() => {
    latest.current = position;
  }, [position]);

  // How many pixels of photo are hidden past the frame on each axis.
  const scale = natural.width && natural.height
    ? Math.max(frame.width / natural.width, frame.height / natural.height)
    : 0;
  const overflowX = natural.width * scale - frame.width;
  const overflowY = natural.height * scale - frame.height;
  const canDrag = overflowX > 1 || overflowY > 1;

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 1,
    activeCursor: 'grabbing',
    mouseButton: MouseButton.LEFT,
    onBegin: () => onDraggingChange?.(true),
    onFinalize: () => onDraggingChange?.(false),
    onUpdate: (event) => {
      const current = latest.current;
      // Dragging the photo right shows more of its left side, so the percentage goes down.
      const next = {
        x: overflowX > 1 ? clampPercent(current.x - (event.changeX / overflowX) * 100) : current.x,
        y: overflowY > 1 ? clampPercent(current.y - (event.changeY / overflowY) * 100) : current.y,
      };
      latest.current = next;
      onChange(next);
    },
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setFrame({ width, height });
  };

  return (
    <GestureDetector gesture={pan} touchAction="none" userSelect="none" enableContextMenu={false}>
      <View
        accessible
        accessibilityLabel="Missionary photo preview"
        accessibilityHint={canDrag ? 'Drag the photo to choose which part shows on the home page.' : undefined}
        onLayout={handleLayout}
        style={[styles.frame, style]}
      >
        <Image
          source={source}
          contentFit="cover"
          contentPosition={photoContentPosition(position)}
          onLoad={(event) => setNatural({ width: event.source.width, height: event.source.height })}
          style={StyleSheet.absoluteFill}
        />
        {canDrag && (
          <View style={styles.hint} pointerEvents="none">
            <SymbolView
              name={{ ios: 'arrow.up.and.down.and.arrow.left.and.right', android: 'open_with', web: 'open_with' }}
              tintColor={colors.white}
              size={13}
            />
            <Text style={styles.hintText}>Drag to adjust</Text>
          </View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden', borderRadius: 12, backgroundColor: '#F4F6F8' },
  hint: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 50, 85, 0.75)',
  },
  hintText: { color: colors.white, fontSize: 12, fontWeight: '700' },
});
