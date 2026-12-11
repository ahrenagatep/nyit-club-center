import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { AppIcon } from "@/components/app-icon";
import { HeaderActions } from "@/components/header-actions";

import {
  CategoryChip,
  ClubRow,
  EmptyState,
  openClub,
} from "@/components/club-cards";
import { ClubEventCard } from "@/components/club-event-card";
import type { ThemeColors } from "@/constants/theme";
import {
  CATEGORIES,
  recommendedClubs,
  roleLabel,
  useClubs,
  type Category,
} from "@/lib/clubs";
import { useEvents } from "@/lib/events";

import { useAppState } from "@/state/app-state";
import { useAuth } from "@/state/auth";
import { useTheme, useThemedStyles } from "@/state/theme";

// How many upcoming events to preview on Home; "View all" opens the Events tab.
const HOME_EVENT_LIMIT = 2;

// Opens the Explore tab, optionally pre-filtered, pre-searched, or with the sort panel open.
function openExplore(
  params: { category?: Category; q?: string; filters?: "1" } = {},
) {
  router.navigate({ pathname: "/explore", params });
}

export default function HomeScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const { myClubs, joinedClubIds, memberCount } = useAppState();
  const { user } = useAuth();

  // clubs you haven't joined, ones like your clubs' categories first (lib/clubs.ts recommendedClubs)
  const { clubs, loading, error } = useClubs();
  const recommended = useMemo(
    () =>
      recommendedClubs(
        clubs,
        joinedClubIds,
        myClubs.map((club) => club.category),
        memberCount,
      ),
    [clubs, joinedClubIds, myClubs, memberCount],
  );

  // the server returns upcoming events soonest first, so limit gives the next few
  const upcoming = useEvents({ limit: HOME_EVENT_LIMIT });
  const yourClubs = myClubs;

  // Search runs on Explore so Home stays a preview; the box clears for next time.
  const submitSearch = () => {
    const q = search.trim();
    openExplore(q ? { q } : {});
    setSearch("");
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.welcomeText}>Welcome back,</Text>
          <Text style={styles.name} accessibilityRole="header">
            {/* signed-in screens only, and first_name is required, so there's always a name */}
            {user?.first_name}
          </Text>
        </View>

        {/* bell + profile picture, the same component every main tab uses */}
        <HeaderActions />
      </View>

      {/* SEARCH & FILTER */}
      {/* Displays the search bar and club category buttons */}
      <View style={styles.searchCard}>
        <View style={styles.searchBar}>
          <Pressable
            onPress={submitSearch}
            style={({ pressed }) => [
              styles.searchIconButton,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Search"
            accessibilityHint="Shows matching clubs and events on the Explore tab"
          >
            <AppIcon name="search" size={22} style={styles.searchIcon} />
          </Pressable>

          <TextInput
            style={styles.searchText}
            placeholder="Search clubs, events, people..."
            placeholderTextColor={colors.placeholderOnSurface}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={submitSearch}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search clubs, events, people"
          />

          <Pressable
            onPress={() => openExplore({ filters: "1" })}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Filter and sort clubs"
          >
            <Text style={styles.filterIcon}>▽</Text>
          </Pressable>
        </View>

        <View style={styles.categoryRow}>
          <CategoryChip
            label="All"
            accessibilityLabel="All clubs"
            active
            onPress={() => openExplore()}
          />

          {CATEGORIES.map((category) => (
            <CategoryChip
              key={category}
              label={category}
              accessibilityLabel={`${category} clubs`}
              active={false}
              onPress={() => openExplore({ category })}
            />
          ))}
        </View>
      </View>

      {/* RECOMMENDED FOR YOU */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Recommended for You
        </Text>

        <Pressable
          onPress={() => openExplore()}
          style={styles.linkButton}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel="See all clubs"
        >
          <Text style={styles.sectionLink}>See all ›</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={Platform.OS === "web"}
        contentContainerStyle={styles.clubRow}
      >
        {loading && <Text style={styles.recommendedMessage}>Loading clubs...</Text>}
        {!loading && error && (<Text style={styles.recommendedMessage} accessibilityRole="alert">{error}</Text>)}
        {!loading && !error && recommended.length === 0 && (
          <Text style={styles.recommendedMessage}>No clubs yet.</Text>
        )}
        {recommended.map((club) => {
          const members = memberCount(club);
          return (
            <Pressable
              key={club.club_id}
              onPress={() => openClub(club.club_id)}
              style={({ pressed }) => [
                styles.clubCard,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${club.name}, ${members} members, ${club.category}`}
              accessibilityHint="Opens the club page"
            >
              <AppIcon name={club.icon} size={38} style={styles.clubIcon} />

              <Text style={styles.clubName}>{club.name}</Text>

              <Text style={styles.clubMembers}>{members} members</Text>

              <View style={styles.tag}>
                <Text style={styles.tagText}>{club.category}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* UPCOMING EVENTS */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Upcoming Events
        </Text>

        <Pressable
          onPress={() => router.navigate("/events")}
          style={styles.linkButton}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel="View all events"
        >
          <Text style={styles.sectionLink}>View all ›</Text>
        </Pressable>
      </View>

      {upcoming.loading ? (
        <Text style={styles.recommendedMessage}>Loading events…</Text>
      ) : upcoming.error ? (
        <EmptyState icon="warning" title="Couldn't load events" message={upcoming.error} />
      ) : upcoming.events.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No upcoming events"
          message="Check back later for new events from your clubs."
        />
      ) : (
        // same card as the club page, plus the host club since Home mixes clubs
        upcoming.events.map((event) => <ClubEventCard key={event.event_id} event={event} showClub />)
      )}

      {/* YOUR CLUBS */}
      {/* Shows clubs that the student has already joined */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Your Clubs
        </Text>

        <Pressable
          onPress={() => router.push("/my-clubs")}
          style={styles.linkButton}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel="View all of your clubs"
        >
          <Text style={styles.sectionLink}>View all ›</Text>
        </Pressable>
      </View>

      {yourClubs.length === 0 ? (
        <EmptyState
          icon="search"
          title="You haven't joined any clubs yet"
          message="Tap See all above to browse clubs."
        />
      ) : (
        yourClubs.map((club) => (
          <ClubRow
            key={club.club_id}
            club={club}
            subtitle={roleLabel(club.role)}
          />
        ))
      )}
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({

  recommendedMessage: {
    fontSize: 17,
    color: colors.textMuted,
    marginLeft: 20,
  },

  pressed: {
    opacity: 0.7,
  },

  iconButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },

  searchIconButton: {
    minHeight: 44,
    justifyContent: "center",
  },

  linkButton: {
    minHeight: 44,
    justifyContent: "center",
  },

  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    paddingBottom: 35,
  },

  header: {
    backgroundColor: colors.header,
    paddingTop: 70,
    paddingHorizontal: 26,
    paddingBottom: 88,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  welcomeText: {
    color: colors.onHeader,
    fontSize: 19,
  },

  name: {
    color: colors.onHeader,
    fontSize: 30,
    fontWeight: "bold",
    marginTop: 4,
  },

  searchCard: {
    backgroundColor: colors.surface,
    marginHorizontal: 20,
    marginTop: -38,
    borderRadius: 24,
    padding: 16,

    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 4,
    },

    elevation: 5,
  },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
  },

  searchIcon: {
    marginRight: 10,
  },

  searchText: {
    flex: 1,
    minHeight: 44,
    color: colors.textOnSurface,
    fontSize: 17,
    letterSpacing: 0,
  },

  filterIcon: {
    fontSize: 21,
    color: colors.textFilterIcon,
  },

  // wraps instead of scrolling sideways, so every category fits any screen width
  categoryRow: {
    marginTop: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  sectionHeader: {
    marginTop: 30,
    marginBottom: 15,
    marginHorizontal: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sectionTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: colors.text,
  },

  sectionLink: {
    color: colors.textAccent,
    fontSize: 17,
    fontWeight: "600",
  },

  clubRow: {
    paddingHorizontal: 20,
    gap: 14,
  },

  clubCard: {
    width: 190,
    minHeight: 230,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 18,
    backgroundColor: colors.surface,
  },

  clubIcon: {
    marginBottom: 16,
  },

  clubName: {
    fontSize: 19,
    fontWeight: "600",
    color: colors.textOnSurface,
  },

  clubMembers: {
    fontSize: 15,
    color: colors.textMutedOnSurface,
    marginTop: 8,
  },

  tag: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: colors.tagBackground,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },

  tagText: {
    color: colors.textAccentOnSurface,
    fontSize: 14,
  },
});
