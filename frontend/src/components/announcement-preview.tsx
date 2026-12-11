/**
 * The club page's Announcements section: a header with "View all ›" and the newest few
 * announcements as small cards. Tapping a card or "View all" opens the full list.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import type { ThemeColors } from '@/constants/theme';
import type { ApiAnnouncement } from '@/lib/api';
import { formatAnnouncementDate, posterName, useAnnouncements } from '@/lib/announcements';
import { useThemedStyles } from '@/state/theme';

// how many to show here; same idea as Home's 2-event preview
const PREVIEW_COUNT = 2;

export function openAnnouncements(clubId: number, name: string) {
  router.push({ pathname: '/club-announcements', params: { clubId: String(clubId), name } });
}

function PreviewCard({ announcement, onPress }: { announcement: ApiAnnouncement; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const poster = posterName(announcement);
  const date = formatAnnouncementDate(announcement.sent_at);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${announcement.title}. ${announcement.content}. Posted by ${poster}, ${date}`}
      accessibilityHint="Opens all announcements">
      <Text style={styles.title} numberOfLines={1}>
        {announcement.title}
      </Text>
      {/* clipped to 2 lines; the full text is on the announcements screen */}
      <Text style={styles.content} numberOfLines={2}>
        {announcement.content}
      </Text>
      <Text style={styles.meta}>
        {poster} · {date}
      </Text>
    </Pressable>
  );
}

/** Pass clubId = null to skip loading (e.g. not a member, so the section isn't shown). */
export function AnnouncementPreview({ clubId, clubName }: { clubId: number | null; clubName: string }) {
  const styles = useThemedStyles(createStyles);
  // the API has no ?limit=, so this loads the club's whole list and shows the top few
  const { announcements, loading, error } = useAnnouncements(clubId);
  if (clubId === null) return null;
  const open = () => openAnnouncements(clubId, clubName);

  let body;
  if (loading && announcements.length === 0) body = <Text style={styles.note}>Loading announcements…</Text>;
  else if (error && announcements.length === 0) body = <Text style={styles.note}>Couldn't load announcements.</Text>;
  else if (announcements.length === 0) body = <Text style={styles.note}>No announcements yet</Text>;
  else
    body = announcements
      .slice(0, PREVIEW_COUNT)
      .map((a) => <PreviewCard key={a.announcement_id} announcement={a} onPress={open} />);

  return (
    <>
      <View style={styles.header}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Announcements
        </Text>
        <Pressable
          onPress={open}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="View all announcements">
          <Text style={styles.linkText}>View all ›</Text>
        </Pressable>
      </View>
      {body}
    </>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  // same spacing as the page's other section titles, plus room for the link on the right
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 26,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
  },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingLeft: 8,
  },
  linkText: {
    color: colors.textAccent,
    fontSize: 17,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  // same outline card as the announcements screen
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.borderAnnouncements,
    borderRadius: 14,
    padding: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
  },
  content: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  meta: {
    fontSize: 13,
    color: colors.textMutedAnnouncements,
    marginTop: 8,
  },
  note: {
    marginHorizontal: 20,
    fontSize: 15,
    color: colors.textMutedAnnouncements,
  },
});
