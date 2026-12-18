// tappable profile picture: choose a photo from the library, upload it, and update the logged-in user.

import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { ChatAvatar } from "@/components/chat-avatar";
import type { ThemeColors } from "@/constants/theme";
import { API_URL, ApiError, usersApi, type AuthUser } from "@/lib/api";
import { useAuth } from "@/state/auth";
import { useThemedStyles } from "@/state/theme";

import { AppIcon } from "@/components/app-icon";

const MAX_BYTES = 2 * 1024 * 1024; // same 2MB limit as the backend

// what kind of image a file really is, from its first bytes (base64 of the JPEG / PNG "magic numbers").
// the picker's mimeType can be wrong after cropping, and the server checks these same bytes.
function imageTypeFromBase64(head: string): "image/jpeg" | "image/png" | null {
  if (head.startsWith("/9j/")) return "image/jpeg"; // FF D8 FF
  if (head.startsWith("iVBORw0KGgo")) return "image/png"; // 89 50 4E 47 0D 0A 1A 0A
  return null;
}

export function AvatarPicker({ size = 72 }: { size?: number }) {
  const styles = useThemedStyles(createStyles);
  const { session, user, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const name = user?.first_name || user?.username || "Student";

  // phones (Android + iOS): send the picture file straight from the phone's storage.
  // turning it into a Blob and sending that with fetch is unreliable on Android: the server got bytes
  // that weren't a JPEG/PNG and answered "File is not a valid JPEG or PNG image".
  async function uploadFromFile(token: string, uri: string) {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && info.size > MAX_BYTES) {
      setError("That image is over 2MB. Try a smaller one.");
      return;
    }

    const head = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 12,
    });
    const type = imageTypeFromBase64(head);
    if (!type) {
      setError("Please choose a JPEG or PNG image.");
      return;
    }

    const res = await FileSystem.uploadAsync(`${API_URL}/users/me/avatar`, uri, {
      httpMethod: "PUT",
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        "Content-Type": type,
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    let data: { user?: AuthUser; error?: string } = {};
    try {
      data = JSON.parse(res.body || "{}");
    } catch {
      // not JSON (e.g. a proxy error page); the status below still says what happened
    }
    if (res.status < 200 || res.status >= 300 || !data.user) {
      throw new ApiError(res.status, data.error ?? `Couldn't upload your picture (error ${res.status}).`);
    }
    await updateUser(data.user);
  }

  async function pickAndUpload() {
    if (!session || busy) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true, // lets the user crop to a square
      aspect: [1, 1],
      quality: 0.5, // smaller file so it stays under 2MB
    });
    if (result.canceled) return;

    setBusy(true);
    setError("");
    try {
      const asset = result.assets[0];

      if (Platform.OS !== "web") {
        await uploadFromFile(session.access_token, asset.uri);
        return;
      }

      // web: the browser gives us the picture as a Blob, which uploads fine with fetch
      const raw = await (await fetch(asset.uri)).blob();
      const type = asset.mimeType === "image/png" ? "image/png" : "image/jpeg"; // the picker re-encodes to JPEG at quality 0.5
      const blob = new Blob([raw], { type });

      if (blob.type !== "image/jpeg" && blob.type !== "image/png") {
        setError("Please choose a JPEG or PNG image.");
        return;
      }
      if (blob.size > MAX_BYTES) {
        setError("That image is over 2MB. Try a smaller one.");
        return;
      }

      const { user: updated } = await usersApi.uploadAvatar(
        session.access_token,
        blob,
      );
      await updateUser(updated);
    } catch (e) {
      console.warn("[avatar] upload failed:", e); // shows in the Expo terminal, for debugging
      setError(
        e instanceof ApiError ? e.message : "Couldn't upload your picture.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!session || busy) return;
    setBusy(true);
    setError("");
    try {
      const { user: updated } = await usersApi.removeAvatar(
        session.access_token,
      );
      await updateUser(updated);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Couldn't remove your picture.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={pickAndUpload}
        disabled={busy}
        style={({ pressed }) => pressed && styles.pressed}
        accessibilityRole="button"
        accessibilityLabel="Change profile picture"
      >
        {/* key resets ChatAvatar's "broken image" state when the URL changes */}
        <ChatAvatar
            key={user?.profile_image ?? "none"}
            name={name}
            imageUrl={user?.profile_image}
            size={size}
          />
          {/* small camera badge so it's obvious the picture can be changed */}
          <View style={styles.badge}>
            <AppIcon name="camera" size={22} />
          </View>
      </Pressable>

      {busy ? <Text style={styles.hint}>Saving…</Text> : null}
      {user?.profile_image && !busy ? (
        <Pressable
          onPress={remove}
          accessibilityRole="button"
          accessibilityLabel="Remove profile picture"
        >
          <Text style={styles.link}>Remove photo</Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: { alignItems: "center" },
    pressed: { opacity: 0.7 },
    // the picker sits inside Profile's card (`surface`), so its text uses the *OnSurface jobs
    hint: { marginTop: 6, fontSize: 13, color: colors.textOnSurface },
    link: { marginTop: 6, fontSize: 13, color: colors.textAccentOnSurface },
    error: { marginTop: 6, fontSize: 13, color: colors.textOnSurface },
    badge: {
      position: "absolute",
      left: -2,
      top: -2,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: "#FFFFFF", // the icon is dark, so a white circle keeps it readable in every theme
      borderWidth: 2,
      borderColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
  });
