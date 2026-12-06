import { Tabs } from 'expo-router';
import { createContext, useContext, useState } from 'react';
import { Image, Text, View, type ColorValue } from 'react-native';

import { colors } from '@/theme/colors';
import chatBlue from '../../../assets/images/chat-blue.png';
import chatLightBlue from '../../../assets/images/chat-light-blue.png';
import homeBlue from '../../../assets/images/home-blue.png';
import homeLightBlue from '../../../assets/images/home-light-blue.png';
import missionaryBlue from '../../../assets/images/missionary-blue.png';
import missionaryLightBlue from '../../../assets/images/missionary-light-blue.png';
import settingsBlue from '../../../assets/images/settings-blue.png';
import settingsLightBlue from '../../../assets/images/settings-light-blue.png';

type TabName = 'home' | 'missionary' | 'chat' | 'settings';

const tabAssets: Record<TabName, { idle: number; active: number }> = {
  home: { idle: homeLightBlue, active: homeBlue },
  missionary: { idle: missionaryLightBlue, active: missionaryBlue },
  chat: { idle: chatLightBlue, active: chatBlue },
  settings: { idle: settingsLightBlue, active: settingsBlue },
};

const TabHoverContext = createContext<{
  hoveredTab: TabName | null;
  setHoveredTab: (tab: TabName | null) => void;
}>({ hoveredTab: null, setHoveredTab: () => {} });

function tabIcon(tab: TabName) {
  return function TabIcon({ focused }: { color: ColorValue; focused: boolean }) {
    const { hoveredTab, setHoveredTab } = useContext(TabHoverContext);
    const highlighted = focused || hoveredTab === tab;
    const iconSize = tab === 'missionary' ? 56 : tab === 'chat' ? 44 : 48;

    return (
      <View
        onPointerEnter={() => setHoveredTab(tab)}
        onPointerLeave={() => setHoveredTab(null)}
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 14,
          paddingVertical: 3,
          borderRadius: 999,
          transform: [{ translateY: 6 }],
        }}>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 8,
            right: 0,
            bottom: -8,
            left: 0,
            borderRadius: 999,
            backgroundColor: highlighted ? colors.tabActiveBg : 'transparent',
          }}
        />
        <Image
          source={highlighted ? tabAssets[tab].active : tabAssets[tab].idle}
          resizeMode="contain"
          style={{ width: iconSize, height: iconSize }}
        />
      </View>
    );
  };
}

function tabLabel(tab: TabName, title: string) {
  return function TabLabel({ focused, color }: { focused: boolean; color: ColorValue }) {
    const { hoveredTab } = useContext(TabHoverContext);
    const isHovered = hoveredTab === tab;

    return (
      <Text
        style={{
          color: isHovered ? colors.navy : color,
          fontFamily: 'DM Sans',
          fontSize: 11,
          fontWeight: '600',
          opacity: focused && !isHovered ? 1 : undefined,
          transform: [{ translateY: 9 }],
        }}>
        {title}
      </Text>
    );
  };
}

export default function TabLayout() {
  const [hoveredTab, setHoveredTab] = useState<TabName | null>(null);

  return (
    <TabHoverContext.Provider value={{ hoveredTab, setHoveredTab }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.navy,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarStyle: {
            backgroundColor: colors.white,
            borderTopColor: colors.border,
            height: 80,
            paddingTop: 5,
            paddingBottom: 5,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: tabIcon('home'),
            tabBarLabel: tabLabel('home', 'Home'),
          }}
        />
        <Tabs.Screen
          name="missionary"
          options={{
            title: 'Missionary',
            tabBarIcon: tabIcon('missionary'),
            tabBarLabel: tabLabel('missionary', 'Missionary'),
          }}
        />
        <Tabs.Screen
          name="updates"
          options={{
            title: 'Updates',
            tabBarIcon: tabIcon('chat'),
            tabBarLabel: tabLabel('chat', 'Updates'),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: tabIcon('settings'),
            tabBarLabel: tabLabel('settings', 'Settings'),
          }}
        />
      </Tabs>
    </TabHoverContext.Provider>
  );
}
