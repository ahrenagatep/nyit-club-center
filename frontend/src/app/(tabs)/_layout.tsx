import { Image, type ImageSourcePropType } from "react-native";
import { Tabs } from "expo-router";

import { useTheme } from "@/state/theme";

// the tab bar's custom icons (512x512 PNGs with see-through backgrounds), drawn at TAB_ICON_SIZE
const TAB_ICONS = {
  home: require("@/assets/images/tab-bar/home.png"),
  compass: require("@/assets/images/tab-bar/compass.png"),
  brain: require("@/assets/images/tab-bar/brain.png"),
  calendar: require("@/assets/images/tab-bar/calendar.png"),
  chat: require("@/assets/images/tab-bar/chat.png"),
} satisfies Record<string, ImageSourcePropType>;

const TAB_ICON_SIZE = 24; // the usual tab bar icon size; fits the bar above the tab's label

/** Tab icon image. Dimmed when its tab isn't selected; the label under it names the tab. */
function TabIcon({ icon, focused }: { icon: keyof typeof TAB_ICONS; focused: boolean }) {
  return (
    <Image
      source={TAB_ICONS[icon]}
      style={{ width: TAB_ICON_SIZE, height: TAB_ICON_SIZE, opacity: focused ? 1 : 0.55 }}
      resizeMode="contain"
      importantForAccessibility="no"
      accessibilityElementsHidden
    />
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // the selected tab's label is text on the bar (`surface`), so it uses the accent made for text there
        // (same blue as primaryOnSurface in Light/NYIT/Cosmo; in Dark the button blue is too dim to read)
        tabBarActiveTintColor: colors.textAccentOnSurface,
        tabBarInactiveTintColor: colors.textTabInactive,
        tabBarStyle: {
          backgroundColor: colors.surface,
        },
        // the icon slot defaults to 28 tall; our icons are 24, so trimming the slot to match gives
        // the label the room its 14pt line needs (at 28 the bottom of every label was cut off)
        tabBarIconStyle: { height: TAB_ICON_SIZE },
        // the -5 side margins undo the tab's built-in 5pt side padding for the label only, and 120%
        // (~ the tab's full width) lifts the label's 100% width cap, so the longest label
        // ("Skill Exchange") gets the tab's whole width before it ends in "…"
        tabBarLabelStyle: { lineHeight: 14, marginHorizontal: -5, maxWidth: "120%" },
        // android: slide the tab bar away while the keyboard is open so it doesn't sit on top of
        // the message box in chats (every screen now lives inside a tab, so the bar is always there)
        tabBarHideOnKeyboard: true,
      }}
    >  {/*This makes names for tabs appear on the bottom of the app*/}
      {/* each name is a route group: "(home)" = the Home tab's own stack (see the shared
          (home,explore,…)/_layout.tsx), so screens opened from a tab keep the tab bar */}
      <Tabs.Screen
        name="(home)"
        options={{
          title: "Home",
          tabBarIcon: ({ focused }) => <TabIcon icon="home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="(explore)"
        options={{
          title: "Explore",
          tabBarIcon: ({ focused }) => <TabIcon icon="compass" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="(skill-exchange)"
        options={{
          title: "Skill Exchange",
          tabBarIcon: ({ focused }) => <TabIcon icon="brain" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="(events)"
        options={{
          title: "Events",
          tabBarIcon: ({ focused }) => <TabIcon icon="calendar" focused={focused} />,
        }}
      />

      <Tabs.Screen
        name="(chat)"
        options={{
          title: "Chats",  //recent added tab
          tabBarIcon: ({ focused }) => <TabIcon icon="chat" focused={focused} />,
        }}
      />

      {/* More tab has been deleted, no longer need it*/}

    </Tabs>
  );
}
