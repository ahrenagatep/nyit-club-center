import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppIcon, IconText } from "@/components/app-icon";
import { HeaderActions } from "@/components/header-actions";

import { EmptyState, openClub } from "@/components/club-cards";
import { ClubEventCard } from "@/components/club-event-card";
import type { ThemeColors } from "@/constants/theme";
import {
  CATEGORIES,
  isCategory,
  recommendedClubs,
  searchClubs,
  trendingClubs,
  useClubs,
} from "@/lib/clubs";
import { useEvents } from "@/lib/events";
import { useAppState } from "@/state/app-state";
import { useTheme, useThemedStyles } from "@/state/theme";

type SortOption = "name" | "members";

const SORT_LABELS: Record<SortOption, string> = {
  name: "Name (A–Z)",
  members: "Most members",
};

/**
 * Explore tab: browse, search, and filter clubs (FR-2).
 *
 * Home drives it through route params:
 *   category=<Category>  pre-selects a category chip
 *   q=<text>             fills in the search box (Home's search bar)
 *   filters=1            opens the sort panel (Home's ▽ button)
 * `q` and `filters` are one-shot and cleared after they're applied.
 */
export default function ExploreScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    category?: string;
    q?: string;
    filters?: string;
  }>();
  const category = isCategory(params.category) ? params.category : null;

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("name");
  const [showFilters, setShowFilters] = useState(false);
  const { isJoined, toggleJoin, myClubs, joinedClubIds, memberCount } = useAppState();

// clubs for the Discover list fetched from the backend (GET /clubs) 
const { clubs, loading, error } = useClubs();
  // upcoming events (GET /events) for the search results below; matching happens on the phone
  const upcoming = useEvents();

  const scrollRef = useRef<ScrollView>(null);
  const discoverY = useRef(0);

  useEffect(() => {
    if (params.q !== undefined) {
      setSearch(params.q);
      router.setParams({ q: undefined });
    }
  }, [params.q]);

  useEffect(() => {
    if (params.filters === "1") {
      setShowFilters(true);
      router.setParams({ filters: undefined });
    }
  }, [params.filters]);

  const query = search.trim();
  // "Recommended for You" and "Trending" only show while browsing, not while filtering.
  const browsing = query === "" && category === null;

  // clubs you haven't joined, ones like your clubs' categories first (lib/clubs.ts recommendedClubs)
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
  // the clubs with the most members (lib/clubs.ts trendingClubs)
  const trending = useMemo(
    () => trendingClubs(clubs, memberCount),
    [clubs, memberCount],
  );

  const discoverClubs = useMemo(() => {
    const results = [...searchClubs(query, category, clubs)];
    if (sort === "members") {
      return results.sort((a, b) => memberCount(b) - memberCount(a));
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
  }, [query, category, sort, clubs, memberCount]);

  // Upcoming events whose title or host club matches the search text; the chip filters by the event's category.
  const matchingEvents = useMemo(() => {
    const q = query.toLowerCase();
    if (!q) return [];
    return upcoming.events.filter((event) => {
      const inCategory = category === null || event.category === category;
      const matches =
        event.title.toLowerCase().includes(q) ||
        event.club_name.toLowerCase().includes(q);
      return inCategory && matches;
    });
  }, [query, category, upcoming.events]);

  const selectCategory = (next: string | null) => {
    router.setParams({ category: next ?? undefined });
  };

  // jump down to the full Discover Clubs list
  const scrollToDiscover = () => {
    scrollRef.current?.scrollTo({ y: discoverY.current, animated: true });
  };

  // Trending → "See all": rank every club by members (same as Trending) and jump to the list.
  const showAllTrending = () => {
    setSort("members");
    scrollToDiscover();
  };

  const categoryChips: { label: string; value: string | null }[] = [
    { label: "All", value: null },
    ...CATEGORIES.map((item) => ({ label: item, value: item })),
  ];

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">
          Explore Clubs
        </Text>

        {/* bell + profile, same on every main tab */}
        <HeaderActions />
      </View>

      {/* Search */}
      <View style={styles.searchCard}>
        <View style={styles.searchBar}>
          <AppIcon name="search" size={21} style={styles.searchIcon} />

          <TextInput
            style={styles.searchInput}
            placeholder="Search clubs and events..."
            placeholderTextColor={colors.placeholderOnSurface}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Search clubs and events"
          />

          <Pressable
            onPress={() => setShowFilters((open) => !open)}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: showFilters }}
            accessibilityLabel="Sort clubs"
          >
            <Text style={styles.filterIcon}>▽</Text>
          </Pressable>
        </View>

        {/* Sort options (▽) */}
        {showFilters && (
          <View style={styles.sortPanel}>
            <Text style={styles.sortLabel}>Sort by</Text>
            <View style={styles.sortRow}>
              {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                <Pressable
                  key={option}
                  onPress={() => setSort(option)}
                  style={({ pressed }) => [
                    styles.categoryButton,
                    sort === option && styles.activeCategoryButton,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sort === option }}
                  accessibilityLabel={`Sort by ${SORT_LABELS[option]}`}
                >
                  <Text
                    style={
                      sort === option
                        ? styles.activeCategoryText
                        : styles.categoryText
                    }
                  >
                    {SORT_LABELS[option]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* category Buttons */}
        <View style={styles.categoryRow}>
          {categoryChips.map(({ label, value }) => {
            const active = category === value;
            return (
              <Pressable
                key={label}
                onPress={() => selectCategory(value)}
                style={({ pressed }) => [
                  styles.categoryButton,
                  active && styles.activeCategoryButton,
                  pressed && styles.pressed,
                ]}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${label} clubs`}
              >
                <Text
                  style={active ? styles.activeCategoryText : styles.categoryText}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {browsing && (
        <>
          {/* Recommended for You (moved here from Home) */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Recommended for You
            </Text>

            <Pressable
              onPress={scrollToDiscover}
              style={styles.linkButton}
              hitSlop={8}
              accessibilityRole="link"
              accessibilityLabel="See all clubs"
            >
              <Text style={styles.sectionLink}>See all ›</Text>
            </Pressable>
          </View>

          {loading ? (
            <Text style={styles.emptyRowText}>Loading clubs...</Text>
          ) : error ? (
            // the full error shows under Discover Clubs below
            <Text style={styles.emptyRowText}>Couldn't load clubs.</Text>
          ) : recommended.length === 0 ? (
            // empty either because there are no clubs or you've joined them all
            <Text style={styles.emptyRowText}>
              {clubs.length === 0 ? "No clubs yet." : "You've joined every club."}
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={Platform.OS === "web"}
              contentContainerStyle={styles.horizontalCards}
            >
              {recommended.map((club) => {
                const members = memberCount(club);
                return (
                  <Pressable
                    key={club.club_id}
                    onPress={() => openClub(club.club_id)}
                    style={({ pressed }) => [
                      styles.smallClubCard,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${club.name}, ${members} members, ${club.category}`}
                    accessibilityHint="Opens the club page"
                  >
                    <AppIcon name={club.icon} size={38} style={styles.clubIcon} />
                    <Text style={styles.smallClubName}>{club.name}</Text>
                    <Text style={styles.clubMembers}>{members} members</Text>

                    <View style={styles.tag}>
                      <Text style={styles.tagText}>{club.category}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Trending */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Trending
            </Text>

            <Pressable
              onPress={showAllTrending}
              style={styles.linkButton}
              hitSlop={8}
              accessibilityRole="link"
              accessibilityLabel="See all clubs, most members first"
            >
              <Text style={styles.sectionLink}>See all ›</Text>
            </Pressable>
          </View>

          {loading ? (
            <Text style={styles.emptyRowText}>Loading clubs...</Text>
          ) : error ? (
            // the full error shows under Discover Clubs below
            <Text style={styles.emptyRowText}>Couldn't load clubs.</Text>
          ) : trending.length === 0 ? (
            <Text style={styles.emptyRowText}>No clubs yet.</Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={Platform.OS === "web"}
              contentContainerStyle={styles.horizontalCards}
            >
              {trending.map((club) => {
                const members = memberCount(club);
                return (
                  <Pressable
                    key={club.club_id}
                    onPress={() => openClub(club.club_id)}
                    style={({ pressed }) => [
                      styles.trendingCard,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${club.name}, ${members} members, ${club.category}`}
                    accessibilityHint="Opens the club page"
                  >
                    <AppIcon name={club.icon} size={38} style={styles.clubIcon} />
                    <Text style={styles.trendingName}>{club.name}</Text>
                    <Text style={styles.clubDescription} numberOfLines={3}>
                      {club.description}
                    </Text>
                    <IconText icon="people" size={15} style={styles.trendingInfoRow} textStyle={styles.trendingInfo}>
                      {members} members
                    </IconText>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </>
      )}

      {/* All Clubs */}
      <View
        style={styles.sectionHeader}
        onLayout={(e) => {
          discoverY.current = e.nativeEvent.layout.y;
        }}
      >
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Discover Clubs
        </Text>

        {!browsing && (
          <Text style={styles.resultCount} accessibilityLiveRegion="polite">
            {discoverClubs.length}{" "}
            {discoverClubs.length === 1 ? "club" : "clubs"}
            {category ? ` in ${category}` : ""}
          </Text>
        )}
      </View>

      {loading ? (
        <Text style={styles.emptyRowText}>Loading clubs...</Text>
      ) : error ? (
        <Text style={styles.emptyRowText} accessibilityRole="alert">{error}</Text>
      ) : discoverClubs.length === 0 ? (
        <EmptyState
          icon="search"
          title="No clubs found"
          message="Try a different search or pick another category."
        />
      ) : (
        discoverClubs.map((club) => {
          const joined = isJoined(club.club_id);
          const members = memberCount(club);

          return (
            <View key={club.club_id} style={styles.largeClubCard}>
              <View
                style={styles.clubTopRow}
                accessible
                accessibilityLabel={`${club.name}. ${club.description} ${members} members, ${club.category}`}
              >
                <View style={styles.largeEmojiBox}>
                  <AppIcon name={club.icon} size={36} />
                </View>

                <View style={styles.clubInformation}>
                  <Text style={styles.largeClubName}>{club.name}</Text>
                  <Text style={styles.clubDescription}>{club.description}</Text>

                  <View style={styles.clubStats}>
                    <IconText icon="people" size={15} gap={5} textStyle={styles.statText}>{members} members</IconText>
                  </View>

                  <View style={styles.tag}>
                    <Text style={styles.tagText}>{club.category}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.joinButton,
                    joined && styles.leaveButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => toggleJoin(club.club_id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: joined }}
                  accessibilityLabel={
                    joined ? `Leave ${club.name}` : `Join ${club.name}`
                  }
                >
                  <Text
                    style={[
                      styles.joinButtonText,
                      joined && styles.leaveButtonText,
                    ]}
                  >
                    {joined ? "Leave" : "Join"}
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.viewButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => openClub(club.club_id)}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${club.name}`}
                >
                  <Text style={styles.viewButtonText}>View</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      {/* Events matching the search */}
      {matchingEvents.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Events
            </Text>
          </View>

          {matchingEvents.map((event) => (
            <ClubEventCard key={event.event_id} event={event} showClub />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    paddingBottom: 40,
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

  linkButton: {
    minHeight: 44,
    justifyContent: "center",
  },

  header: {
    backgroundColor: colors.header,
    paddingTop: 70,
    paddingBottom: 75,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  headerTitle: {
    color: colors.onHeader,
    fontSize: 30,
    fontWeight: "bold",
  },

  searchCard: {
    backgroundColor: colors.surface,
    marginHorizontal: 20,
    marginTop: -35,
    borderRadius: 23,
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

  searchInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 17,
    color: colors.textOnSurface,
  },

  filterIcon: {
    fontSize: 21,
    color: colors.textFilterIcon,
  },

  sortPanel: {
    marginTop: 14,
  },

  sortLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 10,
  },

  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  // wraps instead of scrolling sideways, so every category fits any screen width
  categoryRow: {
    marginTop: 17,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  categoryButton: {
    backgroundColor: colors.surfaceMuted,
    paddingVertical: 10,
    paddingHorizontal: 19,
    borderRadius: 15,
  },

  activeCategoryButton: {
    backgroundColor: colors.primaryOnSurface,
  },

  categoryText: {
    color: colors.textOnSurface,
    fontWeight: "600",
    fontSize: 15,
  },

  activeCategoryText: {
    color: colors.onPrimaryOnSurface,
    fontWeight: "600",
    fontSize: 15,
  },

  sectionHeader: {
    marginHorizontal: 20,
    marginTop: 30,
    marginBottom: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  sectionTitle: {
    fontSize: 23,
    fontWeight: "bold",
    color: colors.text,
  },

  sectionLink: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.textAccent,
  },

  resultCount: {
    fontSize: 15,
    color: colors.textMuted,
  },

  emptyRowText: {
    marginHorizontal: 20,
    fontSize: 15,
    color: colors.textMuted,
  },

  horizontalCards: {
    paddingHorizontal: 20,
    gap: 14,
  },

  smallClubCard: {
    width: 180,
    minHeight: 205,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
  },

  clubIcon: {
    marginBottom: 15,
  },

  smallClubName: {
    fontSize: 18,
    fontWeight: "600",
    color: colors.textOnSurface,
  },

  clubMembers: {
    color: colors.textMutedOnSurface,
    fontSize: 14,
    marginTop: 8,
  },

  tag: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 13,
    backgroundColor: colors.tagBackground,
  },

  tagText: {
    color: colors.textAccentOnSurface,
    fontSize: 13,
    fontWeight: "500",
  },

  trendingCard: {
    width: 240,
    minHeight: 220,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
  },

  trendingName: {
    fontSize: 19,
    fontWeight: "600",
    color: colors.textOnSurface,
    marginBottom: 7,
  },

  clubDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMutedOnSurface,
  },

  trendingInfoRow: {
    marginTop: 15,
  },
  trendingInfo: {
    fontSize: 14,
    color: colors.textMutedOnSurface,
  },

  largeClubCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },

  clubTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  largeEmojiBox: {
    width: 65,
    height: 65,
    borderRadius: 16,
    backgroundColor: colors.surfaceMutedEmoji,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },

  clubInformation: {
    flex: 1,
  },

  largeClubName: {
    fontSize: 20,
    fontWeight: "bold",
    color: colors.textOnSurface,
    marginBottom: 5,
  },

  clubStats: {
    flexDirection: "row",
    gap: 15,
    marginTop: 11,
  },

  statText: {
    fontSize: 13,
    color: colors.textMutedOnSurface,
  },

  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },

  joinButton: {
    flex: 1,
    backgroundColor: colors.primaryOnSurface,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 11,
    alignItems: "center",
  },

  joinButtonText: {
    color: colors.onPrimaryOnSurface,
    fontWeight: "600",
    fontSize: 16,
  },

  leaveButton: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderStrongLeave,
  },

  leaveButtonText: {
    color: colors.textOnSurface,
  },

  viewButton: {
    flex: 1,
    backgroundColor: colors.surface,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 11,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.primaryOnSurface,
  },

  viewButtonText: {
    color: colors.textAccentOnSurface,
    fontWeight: "600",
    fontSize: 16,
  },
});
