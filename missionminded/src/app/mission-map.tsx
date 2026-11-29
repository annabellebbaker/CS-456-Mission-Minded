import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, MouseButton, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';

import { AppText as Text } from '@/components/app-text';
import { MissionMap } from '@/components/mission-map';
import { useMissionBoundary } from '@/data/mission-boundary-loader';
import { colors, spacing } from '@/theme/colors';

const MIN_ZOOM = 1.12;
const MAX_ZOOM = 4;

export default function MissionMapScreen() {
  const { missionId = '', missionName = '' } = useLocalSearchParams<{ missionId?: string; missionName?: string }>();
  const boundaryState = useMissionBoundary(missionId, missionName);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState({ scale: MIN_ZOOM, x: 0, y: 0 });

  const clampOffset = (value: number, size: number, zoom: number) => {
    'worklet';
    return Math.max(-size * (zoom - 1) / 2, Math.min(size * (zoom - 1) / 2, value));
  };

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 2,
    activeCursor: 'grabbing',
    mouseButton: MouseButton.LEFT,
    onUpdate: (event) => {
      setView((current) => ({
        ...current,
        x: clampOffset(current.x + event.changeX, mapSize.width, current.scale),
        y: clampOffset(current.y + event.changeY, mapSize.height, current.scale),
      }));
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (event) => {
      setView((current) => {
        const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.scale * event.scaleChange));
        return {
          scale: nextScale,
          x: clampOffset(current.x, mapSize.width, nextScale),
          y: clampOffset(current.y, mapSize.height, nextScale),
        };
      });
    },
  });
  const mapGesture = useSimultaneousGestures(pan, pinch);

  const handleMapLayout = (event: LayoutChangeEvent) => setMapSize({
    width: Math.round(event.nativeEvent.layout.width),
    height: Math.round(event.nativeEvent.layout.height),
  });
  const zoomBy = (factor: number) => {
    setView((current) => ({
      scale: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.scale * factor)),
      x: 0,
      y: 0,
    }));
  };
  const resetZoom = () => {
    setView({ scale: MIN_ZOOM, x: 0, y: 0 });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to missionary details" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>‹</Text>
        </Pressable>
        <Text numberOfLines={1} style={styles.title}>{missionName || 'Mission map'}</Text>
      </View>
      <View onLayout={handleMapLayout} style={styles.mapStage}>
        <GestureDetector gesture={mapGesture} touchAction="none" userSelect="none" enableContextMenu={false}>
          <View style={styles.mapGestureArea}>
            {boundaryState.status === 'ready' && mapSize.height > 0 && (
              <View style={[styles.mapTransform, { transform: [
                { scale: view.scale },
                { translateX: view.x },
                { translateY: view.y },
              ] }]}>
                <MissionMap boundary={boundaryState.boundary} height={mapSize.height} />
              </View>
            )}
            {(boundaryState.status !== 'ready' || mapSize.height === 0) && (
              <View style={styles.message}>
                {boundaryState.status === 'loading' ? <ActivityIndicator color={colors.navy} /> : null}
                <Text style={styles.messageText}>
                  {boundaryState.status === 'loading' ? `Loading the ${missionName || 'mission'} map…` : "We couldn't find a map for this mission yet."}
                </Text>
              </View>
            )}
          </View>
        </GestureDetector>
      </View>
      {boundaryState.status === 'ready' && (
        <View style={styles.controls}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" onPress={() => zoomBy(0.8)} style={styles.controlButton}>
            <Text style={styles.controlText}>−</Text>
          </Pressable>
          <Text style={styles.hint}>Pinch or drag to explore</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" onPress={() => zoomBy(1.25)} style={styles.controlButton}>
            <Text style={styles.controlText}>+</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={resetZoom} style={styles.resetButton}>
            <Text style={styles.resetText}>Reset</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  topBar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.white },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#F0F4F7' },
  backButtonText: { marginTop: -3, color: colors.navy, fontSize: 32, lineHeight: 38 },
  title: { flex: 1, color: colors.navy, fontSize: 19, fontWeight: '700' },
  mapStage: { flex: 1, width: '100%', overflow: 'hidden', backgroundColor: '#EAF2F8' },
  mapGestureArea: { flex: 1, overflow: 'hidden' },
  mapTransform: { width: '100%', height: '100%', position: 'absolute', left: 0, top: 0 },
  controls: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, backgroundColor: colors.white },
  controlButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#F0F4F7' },
  controlText: { color: colors.navy, fontSize: 25, lineHeight: 30, fontWeight: '600' },
  hint: { color: colors.textSecondary, fontSize: 12 },
  resetButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.sm },
  resetText: { color: colors.navy, fontSize: 13, fontWeight: '600' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  messageText: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
});
