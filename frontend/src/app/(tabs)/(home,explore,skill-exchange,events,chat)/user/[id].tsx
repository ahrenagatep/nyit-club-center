// Another student's public profile: avatar, name, major / year, bio and the clubs they're in.
// Loaded from GET /users/:id. The Message button starts a direct message with them.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { ChatAvatar } from "@/components/chat-avatar";
import { openClub } from "@/components/club-cards";
import { KudosBadge } from "@/components/skill-cards";
import { ScreenHeader } from "@/components/screen-header";
import type { ThemeColors } from "@/constants/theme";
import { ApiError, usersApi, type UserProfile } from "@/lib/api";
import { useAuth } from "@/state/auth";
import { useTheme, useThemedStyles } from "@/state/theme";

export default function UserProfileScreen() {
    const styles = useThemedStyles(createStyles);
    const { colors } = useTheme();
    const { session, user: me } = useAuth();
    const { id } = useLocalSearchParams<{ id: string }>();
    const userId = Number(id);

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!session) return;
        // your own profile has its own screen
        if (me?.user_id === userId) {
            router.replace("/profile");
            return;
        }

        let cancelled = false; // ignore the answer if we left this screen or the id changed
        setLoading(true);
        setError("");

        usersApi.get(session.access_token, userId).then((data) => {
            if (!cancelled) setProfile(data);
        }).catch((e) => {
            if (!cancelled) {
                setError(e instanceof ApiError && e.status === 404 ? "User not found." : "Couldn't load this profile.");
            }
        }).finally(() => {
            if (!cancelled) setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [session?.access_token, userId, me?.user_id]);

    if (loading || error || !profile) {
        return (
            <View style={styles.container}>
                <ScreenHeader title={loading ? "Loading…" : "Profile"} />
                <View style={styles.center}>
                    {loading ? (
                        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading profile" />
                    ) : (
                        <Text style={styles.message}>{error || "User not found."}</Text>
                    )}
                </View>
            </View>
        );
    }

    const { user, clubs } = profile;
    const name = `${user.first_name} ${user.last_name}`;
    const details = [user.major, user.school_year].filter(Boolean).join(" · ");

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <ScreenHeader title={name} subtitle={`@${user.username}`} />

            <View style={styles.hero}>
                <ChatAvatar name={name} imageUrl={user.profile_image} size={96} />
                <View style={styles.kudosRow}>
                    <KudosBadge count={user.kudos} />
                </View>
                {details ? <Text style={styles.details}>{details}</Text> : null}
                {user.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}

                <Pressable
                    onPress={() =>
                        router.push({
                            pathname: "/dm-chat",
                            params: { userId: String(user.user_id), name },
                        })
                    }
                    style={({ pressed }) => [
                        styles.messageButton,
                        pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Message ${name}`}
                >
                    <Text style={styles.messageText}>Message</Text>
                </Pressable>
            </View>

            <Text style={styles.sectionTitle} accessibilityRole="header">
                Clubs
            </Text>
            {clubs.length === 0 ? (
                <Text style={styles.message}>
                    {user.first_name} hasn&apos;t joined any clubs yet.
                </Text>
            ) : (
                clubs.map((club) => (
                    <Pressable
                        key={club.club_id}
                        onPress={() => openClub(club.club_id)}
                        style={({ pressed }) => [styles.clubRow, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${club.name}`}
                    >
                        <Text style={styles.clubName}>{club.name}</Text>
                        <Text style={styles.clubMeta}>
                            {club.role.charAt(0).toUpperCase() + club.role.slice(1)} ·{" "}
                            {club.category} · {club.member_count} members
                        </Text>
                    </Pressable>
                ))
            )}
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        content: { paddingBottom: 35 },
        kudosRow: { marginTop: 8 },
        center: {
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
        },
        message: {
            fontSize: 16,
            color: colors.textMuted,
            marginHorizontal: 20,
            textAlign: "center",
        },
        hero: { alignItems: "center", marginTop: 24, paddingHorizontal: 20 },
        details: { marginTop: 12, fontSize: 16, color: colors.textSecondary },
        bio: {
            marginTop: 10,
            fontSize: 16,
            lineHeight: 24,
            color: colors.text,
            textAlign: "center",
        },
        messageButton: {
            marginTop: 18,
            minHeight: 48,
            paddingHorizontal: 36,
            borderRadius: 14,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: colors.primary,
        },
        messageText: { color: colors.onPrimary, fontSize: 17, fontWeight: "bold" },
        pressed: { opacity: 0.7 },
        sectionTitle: {
            marginTop: 28,
            marginBottom: 10,
            marginHorizontal: 20,
            fontSize: 20,
            fontWeight: "bold",
            color: colors.text,
        },
        // each club row is a box (`surfaceMuted`), so its text uses the *OnSurface jobs
        clubRow: {
            marginHorizontal: 20,
            marginBottom: 10,
            padding: 16,
            borderRadius: 14,
            backgroundColor: colors.surfaceMuted,
        },
        clubName: { fontSize: 17, fontWeight: "bold", color: colors.textOnSurface },
        clubMeta: { marginTop: 4, fontSize: 14, color: colors.textMutedOnSurface },
    });
