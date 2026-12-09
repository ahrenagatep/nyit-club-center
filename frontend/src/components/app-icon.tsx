/**
 * The app's black-and-white icon images (they replaced the emojis). 512x512 PNGs with see-through
 * backgrounds in assets/images/icons; brain, calendar, chat and profile reuse the tab bar's images.
 *
 *   <AppIcon name="bell" size={22} />
 *   <IconText icon="clock" textStyle={styles.detailText}>{time}</IconText>   // icon + text on one line
 */
import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

export const APP_ICONS = {
  // reused from the tab bar
  brain: require('@/assets/images/tab-bar/brain.png'),
  calendar: require('@/assets/images/tab-bar/calendar.png'),
  chat: require('@/assets/images/tab-bar/chat.png'),
  profile: require('@/assets/images/tab-bar/profile.png'),
  // the rest
  basketball: require('@/assets/images/icons/basketball.png'),
  bell: require('@/assets/images/icons/bell.png'),
  books: require('@/assets/images/icons/books.png'),
  building: require('@/assets/images/icons/building.png'),
  camera: require('@/assets/images/icons/camera.png'),
  clock: require('@/assets/images/icons/clock.png'),
  controller: require('@/assets/images/icons/controller.png'),
  eye: require('@/assets/images/icons/eye.png'),
  'eye-off': require('@/assets/images/icons/eye-off.png'),
  gear: require('@/assets/images/icons/gear.png'),
  'grad-cap': require('@/assets/images/icons/grad-cap.png'),
  key: require('@/assets/images/icons/key.png'),
  laptop: require('@/assets/images/icons/laptop.png'),
  lock: require('@/assets/images/icons/lock.png'),
  mail: require('@/assets/images/icons/mail.png'),
  masks: require('@/assets/images/icons/masks.png'),
  megaphone: require('@/assets/images/icons/megaphone.png'),
  microphone: require('@/assets/images/icons/microphone.png'),
  music: require('@/assets/images/icons/music.png'),
  'no-entry': require('@/assets/images/icons/no-entry.png'),
  palette: require('@/assets/images/icons/palette.png'),
  party: require('@/assets/images/icons/party.png'),
  people: require('@/assets/images/icons/people.png'),
  pin: require('@/assets/images/icons/pin.png'),
  'raise-hand': require('@/assets/images/icons/raise-hand.png'),
  reply: require('@/assets/images/icons/reply.png'),
  robot: require('@/assets/images/icons/robot.png'),
  search: require('@/assets/images/icons/search.png'),
  star: require('@/assets/images/icons/star.png'),
  stethoscope: require('@/assets/images/icons/stethoscope.png'),
  teacher: require('@/assets/images/icons/teacher.png'),
  trash: require('@/assets/images/icons/trash.png'),
  warning: require('@/assets/images/icons/warning.png'),
};

export type IconName = keyof typeof APP_ICONS;

/** One icon image. Decorative: screen readers skip it, so the text next to it must say what it means. */
export function AppIcon({ name, size = 20, style }: { name: IconName; size?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={APP_ICONS[name]}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      importantForAccessibility="no"
      accessibilityElementsHidden
    />
  );
}

/** An icon followed by text on one line (where an emoji used to start the text, e.g. "🕔 4:00 PM"). */
export function IconText({
  icon,
  size = 16,
  gap = 6,
  style,
  textStyle,
  numberOfLines,
  accessibilityLabel,
  selectable,
  children,
}: {
  icon: IconName;
  size?: number;
  gap?: number;
  /** the row (margins, alignment) */
  style?: StyleProp<ViewStyle>;
  /** the text (color, size) */
  textStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** what a screen reader says for the whole row, when the text alone isn't enough (e.g. "3 comments") */
  accessibilityLabel?: string;
  /** lets people copy the text (e.g. an email address) */
  selectable?: boolean;
  children: ReactNode;
}) {
  // a margin on the text style (e.g. marginTop: 4) spaces the whole row, so the icon stays level with the text
  const { margin, marginTop, marginBottom, marginVertical, marginHorizontal, marginLeft, marginRight, ...text } =
    StyleSheet.flatten(textStyle) ?? {};
  const rowMargins = { margin, marginTop, marginBottom, marginVertical, marginHorizontal, marginLeft, marginRight };
  return (
    <View
      style={[styles.row, { gap }, rowMargins, style]}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}>
      <AppIcon name={icon} size={size} />
      <Text style={[styles.text, text]} numberOfLines={numberOfLines} selectable={selectable}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flexShrink: 1 },
});
