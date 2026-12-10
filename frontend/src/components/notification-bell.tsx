import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { AppIcon } from '@/components/app-icon';
import type { ThemeColors } from '@/constants/theme';
import { useNotifications } from '@/state/notifications';
import { useThemedStyles } from '@/state/theme';

/**
 * Bell button for the blue headers: opens Notifications and shows the unread count.
 * Each screen passes its own button/icon styles so the header layouts stay as they were.
 */
export function NotificationBell({
  style,
  iconStyle,
  pressedStyle,
}: {
  style?: StyleProp<ViewStyle>;
  iconStyle?: StyleProp<TextStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(createStyles);
  const { unreadCount, refreshUnread } = useNotifications();

  useFocusEffect(
    useCallback(() => {
      refreshUnread();
    }, [refreshUnread]),
  );

  const badge = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      style={({ pressed }) => [style, pressed && pressedStyle]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
      <View>
        {/* the bell image is drawn at the size the screen's iconStyle gives (its fontSize) */}
        <AppIcon name="bell" size={StyleSheet.flatten(iconStyle)?.fontSize ?? 24} />
        {unreadCount > 0 && (
          <View style={styles.badge} importantForAccessibility="no-hide-descendants">
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    // danger + onDanger are the palette's matched "red fill + its text" pair (error is a red for text,
    // and in Dark it's too light to hold a white number)
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.onHeader,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.onDanger,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 13,
  },
});
