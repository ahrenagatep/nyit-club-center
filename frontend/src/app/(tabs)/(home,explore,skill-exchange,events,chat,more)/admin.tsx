/** Profile to ADMIN PAGE */

import React from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    View
} from "react-native";
import { ScreenHeader } from "@/components/screen-header";
import type { ThemeColors } from "@/constants/theme";
import { useAuth } from "@/state/auth";
import { useThemedStyles } from "@/state/theme";

export default function AdminScreen() {
    const styles = useThemedStyles(createStyles);
    const { user } = useAuth();
    //const isAdmin = user?.role === "admin";
    const isAdmin = true; // temp for testing

    if (!isAdmin) {
        return (
            <View style={styles.container}>
                <ScreenHeader title="Admin" />
                <Text style={styles.notice}>You do not have permission to access this page.</Text>
            </View>
        );
    }



    return (
        <View style={styles.container}>
            <ScreenHeader title="Admin" subtitle="Manage club requests" />

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionTitle} accessibilityRole="header">Club requests</Text>

                <View style={styles.card}>
                    <Text style={styles.cardTitle}> You're all caught up</Text>
                    <Text style={styles.cardText}> club requests will show up here.</Text>
                </View>
            </ScrollView>
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    notice: {
        margin: 20,
        fontSize: 16,
        color: colors.text,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: "bold",
        color: colors.text,
        marginBottom: 12,
    },
    card: {
        borderWidth: 1,
        borderColor: colors.borderAnnouncements,
        borderRadius: 14,
        padding: 16,
        backgroundColor: colors.surface,
    },
    cardTitle: {
        fontSize: 17,
        fontWeight: "bold",
        color: colors.text,
    },
    cardText: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: 4,
    },
})