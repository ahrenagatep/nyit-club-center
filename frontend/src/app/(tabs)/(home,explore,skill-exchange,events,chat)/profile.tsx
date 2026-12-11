import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppIcon, type IconName } from "@/components/app-icon";
import { AvatarPicker } from '@/components/avatar-picker';

import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    Pressable,
    TextInput,
    Modal,
    KeyboardAvoidingView,
    Platform,
} from "react-native";

import { router, type Href, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols"

import { openClub, openEvent } from "@/components/club-cards";
import { formatEventDate } from "@/lib/events";
import { ApiError, clubRequestsApi, PROFILE_LIMITS, SCHOOL_YEARS, skillApi, usersApi, type SchoolYear, type SkillSummary } from "@/lib/api";
import type { ThemePreference } from "@/lib/theme-storage";
import { KIND_LABEL, STATUS_LABEL, openSkillPost } from "@/components/skill-cards";
import type { ThemeColors } from "@/constants/theme";
import { useAppState } from "@/state/app-state";
import { useAuth } from "@/state/auth";
import { useDarkMode } from "@/state/dark-mode";
import { useTheme, useThemedStyles } from "@/state/theme";

/** How many clubs/events each section shows before "View All". */
const PREVIEW_COUNT = 2;
/** the categories a student can choose for a new club */
const CLUB_CATEGORIES = ["Academic", "Sports", "Arts", "Tech", "Social"];

/** Choices in Settings → Theme; saved between launches (state/dark-mode.tsx). */
const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "nyit", label: "NYIT" },
    { value: "cosmo", label: "Cosmo" },
    { value: "system", label: "Use device setting" },
];

// Previous screen, or Home when there is none (deep link or web refresh), like ScreenHeader.
function goBack() {
    if (router.canGoBack()) {
        router.back();
    } else {
        router.replace("/home");
    }
}

/**
 * Profile (Home → 👤, More → View Profile). Shows the signed-in user, their
 * clubs and RSVPs, and Sign out. Major, school year, and bio are edited in the
 * pop-up and saved to the account (PATCH /users/me).
 */
export default function ProfileScreen() {
    const styles = useThemedStyles(createStyles);
    const { colors } = useTheme();
    const { user, session, signOut, updateUser } = useAuth();
    const { joinedClubIds, rsvpEvents, myClubs, memberCount } = useAppState();
    const { preference, setPreference } = useDarkMode();

    // user is briefly null while signing out, before the redirect to Login.
    const fullName =
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.username || "Student";
    const email = user?.nyit_email ?? "";
    const role = user?.role ?? "student";
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

    //only admins can see
    const isAdmin = role === "admin";
    //const isAdmin = true; //temp for testing***************

    // Most recently joined first
    const recentClubs = myClubs.slice(0, PREVIEW_COUNT);

    // Soonest RSVP'd events that haven't ended (GET /users/me/events, kept in app state)
    const upcomingEvents = rsvpEvents.slice(0, PREVIEW_COUNT);

    const major = user?.major ?? "";
    const schoolYear = user?.school_year ?? "";
    const bio = user?.bio ?? "";

    // Picks up edits made on another device (and fills in sessions saved before
    // these fields existed). Keeps the saved copy if the request fails.
    useEffect(() => {
        if (!session) return;
        let cancelled = false;
        usersApi
            .me(session.access_token)
            .then(({ user: fresh }) => {
                if (!cancelled) updateUser(fresh);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [session, updateUser]);

    // Skill Exchange numbers (post count, Kudos, recent posts), refreshed whenever Profile opens
    const [skillSummary, setSkillSummary] = useState<SkillSummary | null>(null);
    useFocusEffect(
        useCallback(() => {
            if (!session) return;
            skillApi
                .summary(session.access_token)
                .then(setSkillSummary)
                .catch(() => {});
        }, [session]),
    );

    // Controls whether the edit profile form is open
    const [editVisible, setEditVisible] = useState(false);
    // Controls whether the settings sheet is open
    const [settingsVisible, setSettingsVisible] = useState(false);
    //Temp values while user is editing
    const [editMajor, setEditMajor] = useState(major);
    const [editYear, setEditYear] = useState<SchoolYear | "">(schoolYear);
    const [editBio, setEditBio] = useState(bio);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    // request a club pop up form
    const [requestVisible, setRequestVisible] = useState(false);
    const [clubName, setClubName]= useState("");
    const [clubDescription, setClubDescription] = useState("");
    const [clubCategory, setClubCategory] = useState("");
    const [requestError, setRequestError] = useState("");
    const [sendingRequest, setSendingRequest] = useState(false); //true while sending
    const [requestSent, setRequestSent] = useState("") //successfully sent message
    // open pop up
    const openRequestForm = () => {
        setClubName("");
        setClubDescription("");
        setClubCategory("");
        setRequestError("");
        setRequestVisible(true);
    };
    //send form to admin
    const sendClubRequest = async () => {
        if (!session || sendingRequest) return;
        if (!clubName.trim() || !clubDescription.trim() || !clubCategory) {
            setRequestError("Fill in all the fields before sending.");
            return;
        }

        setSendingRequest(true);
        setRequestError("");
        try {
            await clubRequestsApi.create(session.access_token, {
                name: clubName.trim(),
                description: clubDescription.trim(),
                category: clubCategory,
            });
            setRequestVisible(false);
            setRequestSent(`Request for "${clubName.trim()}" sent! An admin will review it.`);
        } catch (error) {
            setRequestError(
                error instanceof ApiError && error.status === 401
                    ? "Your session has expired. Sign out an log in again."
                    : error instanceof Error
                      ? error.message
                      : "Couldn't send your request. Please try again.",  
            );
        } finally {
            setSendingRequest(false);
        }     
    };

    //this opens the edit popup
    const openEditProfile = () => {
        setEditMajor(major);
        setEditYear(schoolYear);
        setEditBio(bio);
        setSaveError("");
        setEditVisible(true);
    };
    //saves edited options to the account, then shows them on the profile page
    const saveProfile = async () => {
        if (!session || saving) return;
        setSaving(true);
        setSaveError("");
        try {
            const { user: saved } = await usersApi.updateMe(session.access_token, {
                major: editMajor.trim() || null,
                school_year: editYear || null,
                bio: editBio.trim() || null,
            });
            await updateUser(saved);
            setEditVisible(false);
        } catch (error) {
            setSaveError(
                error instanceof ApiError && error.status === 401
                    ? "Your session has expired. Sign out and log in again to save changes."
                    : error instanceof Error
                      ? error.message
                      : "Couldn't save your profile. Please try again.",
            );
        } finally {
            setSaving(false);
        }
    }

    // Leaving the screen while the settings sheet is still sliding away leaves it
    // stuck open on web, so iOS and web navigate once onDismiss fires. Android
    // never calls onDismiss and closes the sheet on its own, so it goes right away.
    const pendingHref = useRef<Href | null>(null);
    const openFromSettings = (href: Href) => {
        setSettingsVisible(false);
        if (Platform.OS === "android") {
            router.push(href);
        } else {
            pendingHref.current = href;
        }
    };
    const onSettingsDismissed = () => {
        const href = pendingHref.current;
        pendingHref.current = null;
        if (href) router.push(href);
    };

    const stats: { icon: IconName; count: number; label: string; href: Href }[] = [
        { icon: "people", count: joinedClubIds.length, label: "Clubs Joined", href: "/my-clubs" },
        { icon: "calendar", count: rsvpEvents.length, label: "Events Going", href: "/events" },
        { icon: "brain", count: skillSummary?.post_count ?? 0, label: "Skill Posts", href: "/skill-exchange" },
    ];

    return (
        <>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                {/*Header - user can go back to previous page*/}
                <View style={styles.header}>
                    <Pressable
                        onPress={goBack}
                        style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <Text style={styles.backArrow}>‹</Text>
                    </Pressable>

                    <Text style={styles.headerTitle} accessibilityRole="header">Profile</Text>

                    <Pressable
                        onPress={() => setSettingsVisible(true)}
                        style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Settings"
                    >
                        <AppIcon name="gear" size={26} />
                    </Pressable>
                </View>

                {/* Profile */}
                <View style={styles.profileCard}>
                    <View style={styles.profileTop}>
                        {/* <View style={styles.avatar}>
                            <Text style={styles.avatarIcon} importantForAccessibility="no">👤</Text>
                        </View> */}
                        <AvatarPicker size={72}/>
                        <View style={styles.profileInfo}>
                            <Text style={styles.name}>{fullName}</Text>
                            {major ? <Text style={styles.major}>{major}</Text> : null}
                            {schoolYear ? <Text style={styles.year}>{schoolYear}</Text> : null}
                            <View style={styles.roleTag}>
                                <Text style={styles.roleText}>{roleLabel}</Text>
                            </View>
                        </View>
                        {/* Opens and let users edit their bio and informations */}
                        <Pressable
                            onPress={openEditProfile}
                            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel="Edit profile"
                        >
                            <Text style={styles.editIcon}>✎</Text>
                        </Pressable>
                    </View>

                    {bio ? (
                        <Text style={styles.bio}>{bio}</Text>
                    ) : (
                        <Text style={[styles.bio, styles.placeholder]}>
                            No bio yet. Use ✎ to add your major, school year, and a short bio.
                        </Text>
                    )}

                    <View style={styles.infoRow} accessible accessibilityLabel={`Email: ${email}`}>
                        <AppIcon name="mail" size={18} style={styles.infoIcon} />
                        <Text style={styles.infoText}>{email}</Text>
                    </View>

                    <View
                        style={styles.infoRow}
                        accessible
                        accessibilityLabel={`${skillSummary?.kudos ?? 0} Kudos: Skill Exchange requests and offers fulfilled`}
                    >
                        <AppIcon name="star" size={18} style={styles.infoIcon} />
                        <Text style={styles.infoText}>
                            {skillSummary?.kudos ?? 0} Kudos (requests and offers fulfilled)
                        </Text>
                    </View>

                    <View
                        style={styles.infoRow}
                        accessible
                        accessibilityLabel="School: New York Institute of Technology"
                    >
                        <AppIcon name="grad-cap" size={18} style={styles.infoIcon} />
                        <Text style={styles.infoText}>New York Institute of Technology</Text>
                    </View>
                </View>

                {/*Involved*/}
                <Text style={styles.sectionTitle} accessibilityRole="header">My Involvement</Text>
                {/* Stats Row - clubs joined, events going, skill posts; each opens its list */}
                <View style={styles.statsRow}>
                    {stats.map((stat) => (
                        <Pressable
                            key={stat.label}
                            onPress={() => router.navigate(stat.href)}
                            style={({ pressed }) => [styles.statCard, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`${stat.count} ${stat.label}`}
                        >
                            <AppIcon name={stat.icon} size={24} />
                            <Text style={styles.statNumber}>{stat.count}</Text>
                            <Text style={styles.statLabel}>{stat.label}</Text>
                        </Pressable>
                    ))}
                </View>

                {/* Recent Clubs */}
                <SectionHeader
                    title="Recent Clubs"
                    viewAllLabel="View all your clubs"
                    onViewAll={() => router.navigate("/my-clubs")}
                />

                {recentClubs.length > 0 ? (
                    recentClubs.map((club) => {
                        const members = `${memberCount(club)} members`;
                        return (
                            <ActivityRow
                                key={club.club_id}
                                icon={<AppIcon name={club.icon} size={26} />}
                                title={club.name}
                                subtitle={members}
                                hint="Opens the club page"
                                onPress={() => openClub(club.club_id)}
                            />
                        );
                    })
                ) : (
                    <ActivityRow
                        icon={<AppIcon name="search" size={26} />}
                        title="Find clubs to join"
                        subtitle="You haven't joined any clubs yet"
                        onPress={() => router.navigate("/explore")}
                    />
                )}

                {/*Upcoming Events*/}
                <SectionHeader
                    title="Upcoming Events"
                    viewAllLabel="View all events"
                    onViewAll={() => router.navigate("/events")}
                />

                {upcomingEvents.length > 0 ? (
                    upcomingEvents.map((event) => {
                        const when = formatEventDate(event.event_date);
                        return (
                            <ActivityRow
                                key={event.event_id}
                                icon={<AppIcon name="calendar" size={26} />}
                                title={event.title}
                                subtitle={`${event.club_name} · ${when}`}
                                hint="Opens the event page"
                                onPress={() => openEvent(event.event_id)}
                            />
                        );
                    })
                ) : (
                    <ActivityRow
                        icon={<AppIcon name="calendar" size={26} />}
                        title="Browse events"
                        subtitle="You haven't RSVP'd to any upcoming events"
                        onPress={() => router.navigate("/events")}
                    />
                )}

                {/*Recent skill exchange*/}
                <SectionHeader
                    title="Skill Exchange"
                    viewAllLabel="View all skill posts"
                    onViewAll={() => router.navigate("/skill-exchange")}
                />

                {skillSummary?.recent.length ? (
                    skillSummary.recent.map((post) => (
                        <ActivityRow
                            key={post.post_id}
                            icon={<AppIcon name={post.kind === "offer" ? "teacher" : "raise-hand"} size={26} />}
                            title={post.title}
                            subtitle={`${KIND_LABEL[post.kind]} · ${STATUS_LABEL[post.status]}`}
                            hint="Opens the post"
                            onPress={() => openSkillPost(post.post_id)}
                        />
                    ))
                ) : (
                    <ActivityRow
                        icon={<AppIcon name="brain" size={26} />}
                        title="Share a skill"
                        subtitle="You haven't posted on Skill Exchange yet"
                        onPress={() => router.navigate("/skill-exchange")}
                    />
                )}

                {/*Admin page for ADMINS only */}
                {isAdmin && (
                    <>
                        <Text style={styles.sectionTitle} accessibilityRole="header">Admin</Text>
                        <ActivityRow
                            icon={
                                <SymbolView
                                    name={{ ios: "shield.lefthalf.filled", android: "shield", web: "shield" }}
                                    tintColor={colors.textAccentOnSurface}
                                    size={22}
                                />    
                            }
                            title="Admin page"
                            subtitle="Review club requests"
                            onPress={() => router.push("/admin")}
                        />    
                    </>
                )}

                {/*Start a club */}
                <Text style={styles.sectionTitle} accessibilityRole="header">Start a Club</Text>
                <ActivityRow
                    icon="+"
                    title="Request a club"
                    subtitle="Send a new club to an admin for approval"
                    onPress={openRequestForm}
                /> 
                {requestSent ? (
                    <Text style={styles.requestSent} accessibilityLiveRegion="polite">{requestSent}</Text>
                ) : null}

        
                <Pressable
                    onPress={signOut}
                    style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Sign out"
                >
                    <Text style={styles.signOutText}>Sign out</Text>
                </Pressable>
            </ScrollView>

            <Modal
                visible={editVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setEditVisible(false)}
            >

                {/* Moves the form when the keyboard opens */}
                <KeyboardAvoidingView
                    style={styles.modalBackground}
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                >

                    <View style={styles.editModal} accessibilityViewIsModal>

                        {/* Makes the popup scrollable while keyboard is open */}
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            keyboardDismissMode="interactive"
                            contentContainerStyle={styles.editModalContent}
                        >

                            {/* Edit Profile Header */}
                            <View style={styles.editHeader}>

                                <Text style={styles.editTitle} accessibilityRole="header">Edit Profile</Text>

                                {/* Closes popup without saving */}
                                <Pressable
                                    onPress={() =>
                                        setEditVisible(false)
                                    }
                                    style={styles.closeButtonArea}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close without saving"
                                >
                                    <Text style={styles.closeButton}>✕</Text>
                                </Pressable>
                            </View>

                            {/* Major */}
                            <Text style={styles.formLabel}>Major</Text>

                            {/* User types their major */}
                            <TextInput
                                style={styles.majorInput}
                                placeholder="Enter your major"
                                placeholderTextColor={colors.placeholderOnSurface}
                                value={editMajor}
                                onChangeText={setEditMajor}
                                accessibilityLabel="Major"
                                maxLength={PROFILE_LIMITS.major}
                            />


                            {/* School Year */}
                            <Text style={styles.formLabel}>School Year</Text>

                            <View style={styles.optionRow}>
                                {/*map() creates one selectable button for each school year*/}
                                {SCHOOL_YEARS.map((item) => (

                                    <Pressable
                                        key={item}

                                        style={[
                                            styles.optionButton,
                                            editYear === item &&
                                            styles.selectedOption,
                                        ]}

                                        // tapping the selected year again clears it
                                        onPress={() => setEditYear(editYear === item ? "" : item)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`School year: ${item}`}
                                        accessibilityState={{ selected: editYear === item }}
                                    >

                                        <Text
                                            style={[
                                                styles.optionText,
                                                editYear === item &&
                                                styles.selectedOptionText,
                                            ]}
                                        >
                                            {item}
                                        </Text>

                                    </Pressable>
                                ))}

                            </View>


                            {/* Bio */}
                            <Text style={styles.formLabel}>
                                Bio
                            </Text>

                            <TextInput
                                style={styles.bioInput}

                                // Allows multiple lines of text
                                multiline={true}
                                placeholder="Tell us about yourself..."
                                placeholderTextColor={colors.placeholderOnSurface}
                                value={editBio}
                                onChangeText={setEditBio}
                                maxLength={PROFILE_LIMITS.bio}
                                accessibilityLabel="Bio"
                            />

                            {saveError ? (
                                <Text
                                    style={styles.saveError}
                                    accessibilityRole="alert"
                                    accessibilityLiveRegion="polite"
                                >
                                    {saveError}
                                </Text>
                            ) : null}


                            {/* Save Button */}
                            <Pressable
                                style={({ pressed }) => [
                                    styles.saveButton,
                                    (pressed || saving) && styles.pressed,
                                ]}
                                onPress={saveProfile}
                                disabled={saving}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: saving, busy: saving }}
                            >

                                <Text style={styles.saveButtonText}>
                                    {saving ? "Saving…" : "Save Changes"}
                                </Text>
                            </Pressable>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* popup for making a club*/}
            <Modal
                visible={requestVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setRequestVisible(false)}
            >
                <KeyboardAvoidingView
                    style={styles.modalBackground}
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                >
                    <View style={styles.editModal} accessibilityViewIsModal>
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={styles.editModalContent}
                        >
                            {/* Title/header */}
                            <View style={styles.editHeader}>
                                <Text style={styles.editTitle} accessibilityRole="header">Request a Club</Text>
                                <Pressable
                                    onPress={() => setRequestVisible(false)}
                                    style={styles.closeButtonArea}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="close without sending"
                                >
                                    <Text style={styles.closeButton}>✕</Text>
                                </Pressable>    
                            </View>

                            {/* Club Name */}
                            <Text style={styles.formLabel}>Club Name</Text>
                            <TextInput
                                style={styles.majorInput}
                                placeholder="e.g. Chess Club"
                                placeholderTextColor={colors.placeholderOnSurface}
                                value={clubName}
                                onChangeText={setClubName}
                                maxLength={100}
                                accessibilityLabel="Club Name"
                            />

                            {/* Category buttons */}
                            <Text style={styles.formLabel}>Category</Text>
                            <View style={styles.optionRow}>
                                {CLUB_CATEGORIES.map((item) => (
                                    <Pressable
                                        key={item}
                                        style={[styles.optionButton, clubCategory === item && styles.selectedOption]}
                                        onPress={() => setClubCategory(item)}
                                        accessibilityRole="button"
                                        accessibilityLabel={'Category: ${item}'}
                                        accessibilityState={{ selected: clubCategory === item }}
                                    >
                                        <Text style={[styles.optionText, clubCategory === item && styles.selectedOptionText]}>{item}</Text>
                                    </Pressable>    
                                ))}
                            </View>

                            {/* Club Description */}
                            <Text style={styles.formLabel}>Description</Text>
                            <TextInput
                                style={styles.bioInput}
                                multiline={true}
                                placeholder="Describe the club and its purpose"
                                placeholderTextColor={colors.placeholderOnSurface}
                                value={clubDescription}
                                onChangeText={setClubDescription}
                                accessibilityLabel="Club Description"
                            />

                            {/* Error text */}
                            {requestError ? (
                                <Text style={styles.saveError} accessibilityRole="alert">{requestError}</Text>
                            ) : null}

                            {/*Send*/}                      
                            <Pressable
                                style={({ pressed }) => [styles.saveButton,(pressed || sendingRequest) && styles.pressed,]}
                                onPress={sendClubRequest}
                                disabled={sendingRequest}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: sendingRequest, busy: sendingRequest }}
                            >
                                <Text style={styles.saveButtonText}>{sendingRequest ? "Sending…" : "Send Request"}</Text>
                            </Pressable>        
                        </ScrollView>    
                    </View>
                </KeyboardAvoidingView>    
            </Modal>    


            
            {/* Settings sheet (⚙️) - same look as the edit popup */}
            <Modal
                visible={settingsVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setSettingsVisible(false)}
                onDismiss={onSettingsDismissed}
            >
                <View style={styles.modalBackground}>
                    <View style={styles.editModal} accessibilityViewIsModal>
                        <View style={styles.editHeader}>
                            <Text style={styles.editTitle} accessibilityRole="header">Settings</Text>

                            <Pressable
                                onPress={() => setSettingsVisible(false)}
                                style={styles.closeButtonArea}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel="Close settings"
                            >
                                <Text style={styles.closeButton}>✕</Text>
                            </Pressable>
                        </View>

                        <Pressable
                            onPress={() => openFromSettings("/notifications")}
                            style={({ pressed }) => [styles.settingsRow, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel="Notifications"
                        >
                            <AppIcon name="bell" size={20} style={styles.settingsRowIcon} />
                            <Text style={styles.settingsRowLabel}>Notifications</Text>
                            <Text style={styles.arrow}>›</Text>
                        </Pressable>

                        {/* Theme: light, dark, or follow the device; applies right away and is saved */}
                        <View style={styles.themeSetting}>
                            <View style={styles.themeHeading}>
                                <AppIcon name="palette" size={20} style={styles.settingsRowIcon} />
                                <Text style={styles.settingsRowLabel}>Theme</Text>
                            </View>

                            <View style={styles.optionRow} accessibilityRole="radiogroup" accessibilityLabel="Theme">
                                {THEME_OPTIONS.map((option) => {
                                    const selected = preference === option.value;
                                    return (
                                        <Pressable
                                            key={option.value}
                                            style={[styles.optionButton, selected && styles.selectedOption]}
                                            onPress={() => setPreference(option.value)}
                                            accessibilityRole="radio"
                                            accessibilityLabel={option.label}
                                            aria-checked={selected}
                                        >
                                            <Text style={[styles.optionText, selected && styles.selectedOptionText]}>
                                                {option.label}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>

                        {/* Not built yet (FR-8) */}
                        <View
                            style={[styles.settingsRow, styles.settingsRowDisabled]}
                            accessible
                            accessibilityState={{ disabled: true }}
                            accessibilityLabel="Favorites, coming soon"
                        >
                            <AppIcon name="star" size={20} style={styles.settingsRowIcon} />
                            <Text style={styles.settingsRowLabel}>Favorites</Text>
                            <Text style={styles.comingSoon}>Coming soon</Text>
                        </View>
                    </View>
                </View>
            </Modal>
        </>

    );
}

/** Section title with a "View All" link on the right. */
function SectionHeader({
    title,
    viewAllLabel,
    onViewAll,
}: {
    title: string;
    viewAllLabel: string;
    onViewAll: () => void;
}) {
    const styles = useThemedStyles(createStyles);
    return (
        <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleNoMargin} accessibilityRole="header">{title}</Text>

            <Pressable
                onPress={onViewAll}
                style={({ pressed }) => [styles.viewAllButton, pressed && styles.pressed]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={viewAllLabel}
            >
                <Text style={styles.viewAll}>View All</Text>
            </Pressable>
        </View>
    );
}

/** One tappable card in the Recent Clubs / Upcoming Events / Skill Exchange lists. */
function ActivityRow({
    icon,
    title,
    subtitle,
    hint,
    onPress,
}: {
    icon: React.ReactNode; //we can use emoji or a symbol with <SymbolView>
    title: string;
    subtitle: string;
    hint?: string;
    onPress: () => void;
}) {
    const styles = useThemedStyles(createStyles);
    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [styles.activityCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${subtitle}`}
            accessibilityHint={hint}
        >
            <View style={styles.activityIconBox}>
                {typeof icon === "string" ? <Text style={styles.activityIcon}>{icon}</Text> : icon}
            </View>

            <View style={styles.activityInfo}>
                <Text style={styles.activityTitle}>{title}</Text>
                <Text style={styles.activitySubtitle}>{subtitle}</Text>
            </View>

            <Text style={styles.arrow}>›</Text>
        </Pressable>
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

    // Dark background behind the popup
    modalBackground: {
        flex: 1,
        backgroundColor: colors.backdrop,
        justifyContent: "flex-end",
    },
    // Popup card that slides up from the bottom
    editModal: {
        backgroundColor: colors.surface,

        borderTopLeftRadius: 25,
        borderTopRightRadius: 25,
        paddingHorizontal: 22,
        paddingTop: 20,
        paddingBottom: 40,
    },

    editModalContent: {
        paddingBottom: 20,
    },
    // Places the title and close button on the same row
    editHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 10,
    },

    editTitle: {
        fontSize: 23,
        fontWeight: "bold",
        color: colors.textOnSurface,
    },
    // 44x44 touch target around the ✕
    closeButtonArea: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    closeButton: {
        fontSize: 22,
        color: colors.textMutedOnSurface,
    },
    // Label for Major, School Year, and Bio
    formLabel: {
        fontSize: 16,
        fontWeight: "600",
        color: colors.textOnSurface,
        marginTop: 22,
        marginBottom: 10,
    },
    // Textbox where the user types their major
    majorInput: {
        borderWidth: 1,
        borderColor: colors.borderStrongProfile,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 14,
        color: colors.textOnSurface,
    },
    // Holds the school year selection buttons
    optionRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 9,
    },
    // Default school year button
    optionButton: {
        backgroundColor: colors.surfaceMuted,
        paddingHorizontal: 14,
        paddingVertical: 9,
        minHeight: 44,
        justifyContent: "center",
        borderRadius: 16,
    },
    // Blue style for the selected school year
    selectedOption: {
        backgroundColor: colors.primaryOnSurface,
    },

    optionText: {
        color: colors.textOnSurface,
        fontSize: 13,
    },
    // Makes the selected school year text white
    selectedOptionText: {
        color: colors.onPrimaryOnSurface,
        fontWeight: "600",
    },
    // Multiline textbox for the user's bio
    bioInput: {
        minHeight: 110,
        borderWidth: 1,
        borderColor: colors.borderStrongProfile,
        borderRadius: 14,
        padding: 14,
        fontSize: 14,
        color: colors.textOnSurface,
        textAlignVertical: "top",
    },
    // Button that saves the edited profile information
    saveButton: {
        backgroundColor: colors.primaryOnSurface,
        marginTop: 28,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: "center",
    },

    saveButtonText: {
        color: colors.onPrimaryOnSurface,
        fontSize: 15,
        fontWeight: "600",
    },

    saveError: {
        color: colors.errorProfile,
        fontSize: 14,
        marginTop: 16,
    },

    /* Settings sheet */

    settingsRow: {
        minHeight: 56,
        marginTop: 10,
        paddingHorizontal: 15,
        borderWidth: 1,
        borderColor: colors.borderProfile,
        borderRadius: 15,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surface,
    },

    settingsRowDisabled: {
        backgroundColor: colors.surfaceMuted,
    },

    settingsRowIcon: {
        marginRight: 14,
    },

    settingsRowLabel: {
        flex: 1,
        fontSize: 15,
        fontWeight: "600",
        color: colors.textOnSurface,
    },

    comingSoon: {
        fontSize: 13,
        color: colors.textMutedOnSurface,
    },

    // Theme box: same frame as a settings row, with the choices underneath
    themeSetting: {
        marginTop: 10,
        padding: 15,
        gap: 12,
        borderWidth: 1,
        borderColor: colors.borderProfile,
        borderRadius: 15,
        backgroundColor: colors.surface,
    },

    themeHeading: {
        flexDirection: "row",
        alignItems: "center",
    },


    /* HEADER */

    header: {
        backgroundColor: colors.header,
        paddingTop: 60,
        paddingHorizontal: 20,
        paddingBottom: 75,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    // 44x44 touch target for the back and settings buttons
    headerButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
    },

    backArrow: {
        color: colors.onHeader,
        fontSize: 38,
    },

    headerTitle: {
        color: colors.onHeader,
        fontSize: 27,
        fontWeight: "bold",
    },


    /*Profile */

    profileCard: {
        backgroundColor: colors.surface,
        marginHorizontal: 18,
        marginTop: -55,
        borderRadius: 18,
        padding: 18,
        shadowColor: colors.shadow,
        shadowOpacity: 0.09,
        shadowRadius: 8,
        shadowOffset: {
            width: 0,
            height: 4,
        },

        elevation: 4,
    },

    profileTop: {
        flexDirection: "row",
        alignItems: "center",
    },

    avatar: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: colors.primaryTintProfile,
        alignItems: "center",
        justifyContent: "center",
        marginRight: 15,
    },

    avatarIcon: {
        fontSize: 40,
    },

    profileInfo: {
        flex: 1,
    },

    name: {
        fontSize: 22,
        fontWeight: "bold",
        color: colors.textOnSurface,
    },

    major: {
        fontSize: 15,
        color: colors.textMutedProfile,
        marginTop: 4,
    },

    year: {
        fontSize: 14,
        color: colors.textMutedOnSurface,
        marginTop: 3,
    },

    roleTag: {
        alignSelf: "flex-start",
        marginTop: 8,
        backgroundColor: colors.tagBackground,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },

    roleText: {
        color: colors.textAccentOnSurface,
        fontSize: 13,
        fontWeight: "600",
    },

    editButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
    },

    editIcon: {
        color: colors.textAccentOnSurface,
        fontSize: 27,
    },

    bio: {
        fontSize: 14,
        color: colors.textMutedProfile,
        lineHeight: 20,
        marginTop: 20,
        marginBottom: 12,
    },

    placeholder: {
        fontStyle: "italic",
    },

    infoRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 10,
    },

    infoIcon: {
        marginRight: 10,
    },

    infoText: {
        flexShrink: 1,
        fontSize: 13,
        color: colors.textMutedProfile,
    },

    /* Section */

    sectionTitle: {
        marginHorizontal: 18,
        marginTop: 28,
        marginBottom: 12,
        fontSize: 21,
        fontWeight: "bold",
        color: colors.text,
    },

    sectionTitleNoMargin: {
        fontSize: 21,
        fontWeight: "bold",
        color: colors.text,
    },

    /* Stats */

    statsRow: {
        flexDirection: "row",
        marginHorizontal: 18,
        gap: 10,
    },

    statCard: {
        flex: 1,
        borderWidth: 1,
        borderColor: colors.borderProfile,
        borderRadius: 16,
        paddingVertical: 17,
        paddingHorizontal: 5,
        alignItems: "center",
        backgroundColor: colors.surface,
    },


    statNumber: {
        fontSize: 21,
        fontWeight: "bold",
        color: colors.textOnSurface,
        marginTop: 6,
    },

    statLabel: {
        fontSize: 11,
        color: colors.textMutedOnSurface,
        textAlign: "center",
        marginTop: 4,
    },

    /* Recent Sections */

    sectionHeader: {
        marginHorizontal: 18,
        marginTop: 28,
        marginBottom: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    viewAllButton: {
        minHeight: 44,
        justifyContent: "center",
    },

    viewAll: {
        color: colors.textAccent,
        fontSize: 14,
        fontWeight: "600",
    },

    activityCard: {
        marginHorizontal: 18,
        marginBottom: 11,
        padding: 15,
        borderWidth: 1,
        borderColor: colors.borderProfile,
        borderRadius: 15,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surface,
    },

    activityIconBox: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: colors.primaryTintProfile,
        alignItems: "center",
        justifyContent: "center",
        marginRight: 13,
    },

    activityIcon: {
        fontSize: 24,
        // colors text icons like "Request a club"'s "+" (the other rows pass an <AppIcon> image)
        color: colors.textAccentOnSurface,
    },

    activityInfo: {
        flex: 1,
    },

    activityTitle: {
        fontSize: 15,
        fontWeight: "600",
        color: colors.textOnSurface,
    },

    activitySubtitle: {
        fontSize: 12,
        color: colors.textMutedOnSurface,
        marginTop: 4,
    },

    arrow: {
        fontSize: 27,
        color: colors.textMutedOnSurface,
    },

    /* Sign out */

    signOut: {
        marginHorizontal: 18,
        marginTop: 28,
        minHeight: 52,
        borderRadius: 15,
        borderWidth: 2,
        borderColor: colors.danger,
        justifyContent: "center",
        alignItems: "center",
    },

    signOutText: {
        color: colors.danger,
        fontSize: 16,
        fontWeight: "bold",
    },

    requestSent: {
        marginHorizontal: 18,
        marginTop: 4,
        fontSize: 14,
        color: colors.textAccent,
    },

});

