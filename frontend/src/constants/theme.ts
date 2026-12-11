/**
 * The app's colors, named by the job they do on screen (not by what they look like),
 * so the light and dark palettes share the same names. Screens read them through
 * useTheme() / useThemedStyles() in state/theme.tsx instead of typing hex codes.
 *
 * Every job is listed on the color-jobs page with screenshots of where it's used.
 *
 * Some jobs also have near-identical shades (e.g. textMutedProfile). The group chose
 * to keep those exact shades for now, so each one has its own name: the job, then
 * where it's used. To merge one later, point its users at the main job and delete it.
 */

export const LightColors = {
  // ---------- Page and card backgrounds ----------
  /** Behind everything on a screen. */
  background: '#FFFFFF',
  /** The Verify Email page (the only gray page). */
  backgroundMuted: '#F5F7FA',
  /** Cards, popups, the tab bar, white outline buttons, the selected half of header switches. */
  surface: '#FFFFFF',
  /** Gray boxes: category chips, avatar circles, option buttons, locked fields. */
  surfaceMuted: '#F1F1F3',
  /** Explore: the big emoji box on club cards. */
  surfaceMutedEmoji: '#F3F4F6',
  /** More: the "More coming soon" card. */
  surfaceMutedMore: '#F7F8FA',
  /** Skill Exchange search bar. */
  inputBackground: '#F4F4F6',
  /** Login text boxes. */
  inputBackgroundLogin: '#F5F5F6',
  /** Behind the screens themselves, e.g. while one slides over another (the navigation library's gray). */
  navigationBackground: '#F2F2F2',

  // ---------- The blue header ----------
  /** The blue bar at the top of every screen. */
  header: '#0B55B7',
  /** Titles, back arrows and other white things on the header. */
  onHeader: '#FFFFFF',
  /** Smaller text under header titles. */
  onHeaderMuted: '#E6EEFB',
  /** Sign Up and Forgot Password: "Club & Events Hub" under the logo. */
  onHeaderMutedLogo: '#DCE8FF',
  /** Chats: the subtitle under the title. */
  onHeaderMutedChat: '#D9E6FF',
  /** See-through circles on the header (back button, profile circle). */
  headerButton: 'rgba(255,255,255,0.20)',
  /** Login: the logo tile. */
  headerButtonLogin: 'rgba(255,255,255,0.22)',
  /** Track behind the switches on the header (Lists / Calendar, Requests / Offers). */
  headerControl: '#2467BD',
  /** Chats: track behind the Group Chats / Direct Messages switch. */
  headerControlChat: '#2C6DC5',

  // ---------- NYIT blue: actions and highlights ----------
  /** Filled buttons, selected chips, switches when on, spinners, the active tab. */
  primary: '#0B55B7',
  /** Text on primary buttons and selected chips. */
  onPrimary: '#FFFFFF',
  /** Blue text outside buttons: links, dates, tag text, avatar initials. */
  textAccent: '#0B55B7',
  /** Very light blue fills: avatar circles, date badges, notice boxes. */
  primaryTint: '#E7EFFB',
  /** Profile avatar and activity icons, Skill Exchange active filter tags. */
  primaryTintProfile: '#EAF3FF',
  /** The "Requesting" and "Completed" badges. */
  primaryTintBadge: '#E5EFFF',
  /** Events: date badges on event cards. */
  primaryTintDate: '#E9EEF9',
  /** Chats: avatar circles. */
  primaryTintChat: '#E6EEF9',
  /** Pill behind club tags and Profile's role tag. */
  tagBackground: '#DDEEFF',
  /** Barely-blue boxes: unread notifications, "Waiting for… to reply", "Done?". */
  primarySurface: '#F3F7FD',
  /** Skill Exchange: reply comments. */
  primarySurfaceReply: '#F7F9FC',
  /** Outlines of primarySurface boxes. */
  primaryBorder: '#C9DAF3',
  /** Skill Exchange: outline of reply comments. */
  primaryBorderReply: '#DCE5F2',
  /** Events: the ring around a tapped calendar day. */
  primaryBorderStrong: '#8DB4EA',

  // ---------- Text ----------
  /** Main dark text: titles, names, labels, typed text. */
  text: '#171717',
  /** Form labels. */
  textLabel: '#222222',
  /** Text in chips and tags. */
  textChip: '#1C1C1E',
  /** Login: what you type in the text boxes. */
  textInput: '#111111',
  /** Names of unselected tabs in the bottom bar. */
  textTabInactive: '#000000',
  /** Longer paragraphs: descriptions, comments, messages. */
  textSecondary: '#3F4350',
  /** Gray supporting text and small gray icons. */
  textMuted: '#696C7A',
  /** Profile: major, bio and details. */
  textMutedProfile: '#666A78',
  /** Chats: empty message and last-message previews. */
  textMutedChat: '#6B7280',
  /** Chats: times. */
  textMutedChatTime: '#8A8A8A',
  /** Club Announcements: the button's description on a club page, and the empty message and dates on the Announcements screen. */
  textMutedAnnouncements: '#6B7280',
  /** Login: icons inside the text boxes. */
  textMutedIcon: '#7A7E8C',
  /** Hint text inside empty text boxes. */
  placeholder: '#696C7A',
  /** Login and Sign Up/Forgot Password form boxes. */
  placeholderForm: '#6B6E7A',
  /** Days you can't pick in date pickers. */
  textDisabled: '#B5B7BF',

  // ---------- Borders and lines ----------
  /** Thin outlines around cards and buttons, divider lines. */
  border: '#E2E2E5',
  /** Profile: cards and settings rows. */
  borderProfile: '#E0E2E6',
  /** Chats: lines between chats. */
  borderChat: '#E5E7EB',
  /** Club Announcements: outline of the button on a club page and of announcement cards. */
  borderAnnouncements: '#E5E7EB',
  /** More: the line above "View Profile". */
  borderMore: '#E4E5E8',
  /** Login: outlines of the text boxes. */
  borderLogin: '#E0E1E5',
  /** Darker outlines around text boxes. */
  borderStrong: '#D6D8DD',
  /** Profile: outlines of the Edit Profile text boxes. */
  borderStrongProfile: '#D9DBE1',
  /** Explore: outline of the Leave button. */
  borderStrongLeave: '#D5D7DC',
  /** The line along the top of the bottom tab bar (the navigation library's gray). */
  tabBarBorder: '#D8D8D8',

  // ---------- Errors and destructive actions ----------
  /** Error messages, invalid fields, the notification badge. */
  error: '#C62828',
  /** Profile: the "couldn't save" message. */
  errorProfile: '#B42318',
  /** Sign out, Delete, Cancel this agreement. */
  danger: '#B42318',
  /** Text on red buttons and the notification badge. */
  onDanger: '#FFFFFF',
  /** The pale red "Delete this post?" box. */
  dangerBackground: '#FDECEA',
  /** Club Announcements: the red "Delete" link on announcement cards (plain text on the page, not a button). */
  dangerAnnouncements: '#B42318',

  // ---------- Status badges ----------
  /** Green badge text: OPEN, AVAILABLE, AGREED, Offering. */
  success: '#11633A',
  /** Pale green behind green badges. */
  successBackground: '#DDF8E8',
  /** Login: the "password reset" message box. */
  successBackgroundLogin: '#E6F4EA',
  /** The pale green Contact box on an agreement. */
  successSurface: '#F2FBF6',
  /** Outline of the Contact box. */
  successBorder: '#BFE6CF',
  /** Amber badge text: CLOSED, WAITING FOR A REPLY. */
  warning: '#7A4A00',
  /** Pale amber behind amber badges. */
  warningBackground: '#FFF1D6',
  /** Gray badge text: COMPLETE, UNAVAILABLE, DECLINED, CANCELLED. */
  neutral: '#4A4D57',

  // ---------- Kudos ----------
  /** The number next to ⭐. */
  kudos: '#6B4E00',
  /** Pill behind ⭐ and the number. */
  kudosBackground: '#FFF6D9',
  /** The "asks for Kudos" box. */
  kudosSurface: '#FFF8E1',

  // ---------- On cards and other surfaces ----------
  // The same jobs as above, for things drawn on a card, popup, chip or text box instead of
  // directly on the page. Light and Dark use the same colors either way; themes with a dark
  // page and light cards (NYIT, Cosmo) need different ones. Anything inside <OnSurface>
  // (state/theme.tsx) gets these automatically for the plain names.
  /** Text on a surface (see `text`). */
  textOnSurface: '#171717',
  /** Form labels on a surface (see `textLabel`). */
  textLabelOnSurface: '#222222',
  /** Paragraphs on a surface (see `textSecondary`). */
  textSecondaryOnSurface: '#3F4350',
  /** Gray supporting text on a surface (see `textMuted`). */
  textMutedOnSurface: '#696C7A',
  /** Blue text on a surface (see `textAccent`). */
  textAccentOnSurface: '#0B55B7',
  /** Filled buttons and selected chips on a surface (see `primary`). */
  primaryOnSurface: '#0B55B7',
  /** Text on `primaryOnSurface`. */
  onPrimaryOnSurface: '#FFFFFF',
  /** Outlines and dividers on a surface (see `border`). */
  borderOnSurface: '#E2E2E5',
  /** Darker outlines on a surface (see `borderStrong`). */
  borderStrongOnSurface: '#D6D8DD',
  /** Hint text in a filled text box: search bars, the DM box, Profile's edit popup (see `placeholder`). */
  placeholderOnSurface: '#696C7A',
  /** Login: hint text in the filled text boxes (see `placeholderForm`). */
  placeholderFormOnSurface: '#6B6E7A',
  /** Error text drawn on a card or bar (see `error`), e.g. "Not sent: …" above the chat message box. */
  errorOnSurface: '#C62828',
  /** Home and Explore: the ▽ filter button next to the search bar. */
  textFilterIcon: '#000000',

  // ---------- Switches ----------
  /** Track of a switch that is on. */
  switchTrackOn: '#0B55B7',
  /** Track of a switch that is off. */
  switchTrackOff: '#C9CBD1',
  /** The round knob on a switch. */
  switchThumb: '#FFFFFF',
  /** A switch inside a card, popup or box (see the three above). */
  switchTrackOnOnSurface: '#0B55B7',
  switchTrackOffOnSurface: '#C9CBD1',
  switchThumbOnSurface: '#FFFFFF',

  // ---------- Shadows and dimming ----------
  shadow: '#000000',
  /** Dimmed layer behind popups. */
  backdrop: 'rgba(0,0,0,0.35)',

  // ---------- Startup splash (phones only) ----------
  // app.json repeats splashBackground; app.json can't read this file, so keep them in step.
  splashBackground: '#208AEF',
  splashIconTop: '#3C9FFE',
  splashIconBottom: '#0274DF',
} as const;

export type ThemeColorName = keyof typeof LightColors;

/** A full palette. A dark palette must give every job a color. */
export type ThemeColors = Record<ThemeColorName, string>;

/**
 * Dark mode colors, placeholders until the group picks final ones. Each is the exact
 * inverse of its light color (255 minus red, green and blue), except where noted:
 * the NYIT blue and everything drawn on it stay the same, and colored jobs keep
 * their color with the inverse's brightness. Review page with every swatch:
 * https://claude.ai/artifact/BwUZpEzpBBp6kV1cn9Qbwe
 */
export const DarkColors: ThemeColors = {
  // ---------- Page and card backgrounds ----------
  background: '#08090B',
  backgroundMuted: '#0E1013',
  surface: '#16191E',
  surfaceMuted: '#1E2229',
  surfaceMutedEmoji: '#1B1F25',
  surfaceMutedMore: '#191D22',
  inputBackground: '#1A1D23',
  inputBackgroundLogin: '#1A1D23',
  navigationBackground: '#0E1013',

  // ---------- The blue header ----------
  header: '#0B55B7', // NYIT blue, kept
  onHeader: '#FFFFFF',
  onHeaderMuted: '#E6EEFB',
  onHeaderMutedLogo: '#DCE8FF',
  onHeaderMutedChat: '#D9E6FF',
  headerButton: 'rgba(255,255,255,0.20)',
  headerButtonLogin: 'rgba(255,255,255,0.22)',
  headerControl: '#2467BD',
  headerControlChat: '#2C6DC5',

  // ---------- NYIT blue: actions and highlights ----------
  // Blue tints are kept very dark and low-saturation so they sit on a black page.
  primary: '#0B55B7',
  onPrimary: '#FFFFFF',
  textAccent: '#6AA6F8',
  primaryTint: '#101C30',
  primaryTintProfile: '#0F1B2E',
  primaryTintBadge: '#12213A',
  primaryTintDate: '#101C30',
  primaryTintChat: '#111F36',
  tagBackground: '#17294A',
  primarySurface: '#0F1A2C',
  primarySurfaceReply: '#121B2A',
  primaryBorder: '#223A64',
  primaryBorderReply: '#243A5C',
  primaryBorderStrong: '#2F5799',

  // ---------- Text ----------
  text: '#ECEEF2',
  textLabel: '#D8DBE2',
  textChip: '#E2E5EB',
  textInput: '#F0F2F5',
  textTabInactive: '#FFFFFF',
  textSecondary: '#B9BEC8',
  textMuted: '#8D94A1',
  textMutedProfile: '#8F96A3',
  textMutedChat: '#8B92A0',
  textMutedChatTime: '#868D9A',
  textMutedAnnouncements: '#8B92A0',
  textMutedIcon: '#7F8695',
  placeholder: '#858C99',
  placeholderForm: '#858C99',
  textDisabled: '#464B56',

  // ---------- Borders and lines ----------
  border: '#2A2E36',
  borderProfile: '#2B2F37',
  borderChat: '#292D35',
  borderAnnouncements: '#292D35',
  borderMore: '#2A2E36',
  borderLogin: '#2E323B',
  borderStrong: '#3A3F4A',
  borderStrongProfile: '#393E49',
  borderStrongLeave: '#3C414C',
  tabBarBorder: '#23272E',

  // ---------- Errors and destructive actions ----------
  error: '#F0746A',
  errorProfile: '#F0746A',
  danger: '#E12C1E',
  onDanger: '#FFFFFF',
  dangerBackground: '#2A171B',
  dangerAnnouncements: '#F0746A', // `danger` (#E12C1E) is a button fill for white text; as plain text on the near-black page it's only 4.3:1

  // ---------- Status badges ----------
  success: '#9CEEC5',
  successBackground: '#0D2620',
  successBackgroundLogin: '#0D2620',
  successSurface: '#0F231D',
  successBorder: '#1C5240',
  warning: '#FFCF85',
  warningBackground: '#2E250E',
  neutral: '#AEB4C0',

  // ---------- Kudos ----------
  kudos: '#FFE294',
  kudosBackground: '#2E250E',
  kudosSurface: '#27200D',

  // ---------- On cards and other surfaces ----------
  textOnSurface: '#ECEEF2',
  textLabelOnSurface: '#D8DBE2',
  textSecondaryOnSurface: '#B9BEC8',
  textMutedOnSurface: '#8D94A1',
  textAccentOnSurface: '#6AA6F8',
  primaryOnSurface: '#0B55B7',
  onPrimaryOnSurface: '#FFFFFF',
  borderOnSurface: '#2A2E36',
  borderStrongOnSurface: '#3A3F4A',
  placeholderOnSurface: '#858C99',
  placeholderFormOnSurface: '#858C99',
  errorOnSurface: '#F0746A',
  textFilterIcon: '#FFFFFF',

  // ---------- Switches ----------
  switchTrackOn: '#0B55B7',
  switchTrackOff: '#383D48',
  switchThumb: '#FFFFFF',
  switchTrackOnOnSurface: '#0B55B7',
  switchTrackOffOnSurface: '#383D48',
  switchThumbOnSurface: '#FFFFFF',

  // ---------- Shadows and dimming ----------
  shadow: '#000000',
  backdrop: 'rgba(0,0,0,0.70)',

  // ---------- Startup splash (phones only) ----------
  splashBackground: '#208AEF',
  splashIconTop: '#3C9FFE',
  splashIconBottom: '#0274DF',
};

/**
 * NYIT: the colors of the alternate NYIT logo, measured from it: dark blue #22346E, yellow
 * #F3AA1C and white. The page is dark blue with white text; cards, popups, the tab bar
 * and notice boxes are yellow with dark blue text; small pieces (chips, avatars, badges,
 * filled text boxes) are white so they read on both. Buttons are yellow on the page and
 * dark blue on cards. Status colors (green, amber, red) keep their meaning.
 */
export const NyitColors: ThemeColors = {
  // ---------- Page and card backgrounds ----------
  background: '#22346E',
  backgroundMuted: '#22346E',
  surface: '#F3AA1C',
  surfaceMuted: '#FFFFFF',
  surfaceMutedEmoji: '#FFFFFF',
  surfaceMutedMore: '#F3AA1C',
  inputBackground: '#FFFFFF',
  inputBackgroundLogin: '#FFFFFF',
  navigationBackground: '#22346E',

  // ---------- The blue header ----------
  header: '#18264F',
  onHeader: '#FFFFFF',
  onHeaderMuted: '#D3DAEE',
  onHeaderMutedLogo: '#D3DAEE',
  onHeaderMutedChat: '#D3DAEE',
  headerButton: 'rgba(255,255,255,0.20)',
  headerButtonLogin: 'rgba(255,255,255,0.22)',
  headerControl: '#2E4382',
  headerControlChat: '#2E4382',

  // ---------- NYIT blue: actions and highlights ----------
  primary: '#F3AA1C',
  onPrimary: '#22346E',
  textAccent: '#F3AA1C',
  primaryTint: '#FFFFFF',
  primaryTintProfile: '#FFFFFF',
  primaryTintBadge: '#FFFFFF',
  primaryTintDate: '#FFFFFF',
  primaryTintChat: '#FFFFFF',
  tagBackground: '#FFFFFF',
  primarySurface: '#F3AA1C',
  primarySurfaceReply: '#F6BE4F',
  primaryBorder: '#C98A0F',
  primaryBorderReply: '#D99A1A',
  primaryBorderStrong: '#FFFFFF',

  // ---------- Text ----------
  text: '#FFFFFF',
  textLabel: '#F2F4FA',
  textChip: '#22346E',
  textInput: '#22346E',
  textTabInactive: '#000000',
  textSecondary: '#E4E8F5',
  textMuted: '#C9D1EA',
  textMutedProfile: '#2E3D6B',
  textMutedChat: '#C9D1EA',
  textMutedChatTime: '#AEB9DA',
  textMutedAnnouncements: '#C9D1EA',
  textMutedIcon: '#4C5A88',
  placeholder: '#AEB9DA',
  placeholderForm: '#AEB9DA',
  textDisabled: '#6F7FB0',

  // ---------- Borders and lines ----------
  border: '#3B4E8C',
  borderProfile: '#3B4E8C',
  borderChat: '#3B4E8C',
  borderAnnouncements: '#3B4E8C',
  borderMore: '#C98A0F',
  borderLogin: '#8C9BC9',
  borderStrong: '#8C9BC9',
  borderStrongProfile: '#22346E',
  borderStrongLeave: '#22346E',
  tabBarBorder: '#C98A0F',

  // ---------- Errors and destructive actions ----------
  error: '#FF8F87',
  errorProfile: '#8C1D12',
  danger: '#FF8F87',
  onDanger: '#22346E',
  dangerBackground: '#FFE1DE',
  dangerAnnouncements: '#FF8F87',

  // ---------- Status badges ----------
  success: '#11633A',
  successBackground: '#DDF8E8',
  successBackgroundLogin: '#E6F4EA',
  successSurface: '#E6F4EA',
  successBorder: '#BFE6CF',
  warning: '#7A4A00',
  warningBackground: '#FFF1D6',
  neutral: '#4A4D57',

  // ---------- Kudos ----------
  kudos: '#6B4E00',
  kudosBackground: '#FFF6D9',
  kudosSurface: '#FFF8E1',

  // ---------- On cards and other surfaces ----------
  textOnSurface: '#22346E',
  textLabelOnSurface: '#22346E',
  textSecondaryOnSurface: '#22346E',
  textMutedOnSurface: '#2E3D6B',
  textAccentOnSurface: '#22346E',
  primaryOnSurface: '#22346E',
  onPrimaryOnSurface: '#FFFFFF',
  borderOnSurface: '#C98A0F',
  borderStrongOnSurface: '#22346E',
  placeholderOnSurface: '#4C5A88',
  placeholderFormOnSurface: '#4C5A88',
  errorOnSurface: '#8C1D12', // same deep red as errorProfile; the light `error` pink disappears on yellow
  textFilterIcon: '#22346E',

  // ---------- Switches ----------
  switchTrackOn: '#F3AA1C',
  switchTrackOff: '#4C5A88',
  switchThumb: '#FFFFFF',
  switchTrackOnOnSurface: '#22346E',
  switchTrackOffOnSurface: '#A57510',
  switchThumbOnSurface: '#FFFFFF',

  // ---------- Shadows and dimming ----------
  shadow: '#000000',
  backdrop: 'rgba(10,16,40,0.60)',

  // ---------- Startup splash (phones only) ----------
  splashBackground: '#208AEF',
  splashIconTop: '#3C9FFE',
  splashIconBottom: '#0274DF',
};

/**
 * Cosmo: the Windows 11 "Glow" theme, measured from its wallpaper and theme file. Dim
 * violet #350157 page with glow white #FCE7E7 text (the orb's bright rim); light purple
 * #DCC6F5 cards, popups and tab bar with dim violet text; Glow's own accent, deep violet
 * #680081, for buttons and links on cards. Status colors keep their meaning.
 */
export const CosmoColors: ThemeColors = {
  // ---------- Page and card backgrounds ----------
  background: '#350157',
  backgroundMuted: '#350157',
  surface: '#DCC6F5',
  surfaceMuted: '#F6EFFD',
  surfaceMutedEmoji: '#F6EFFD',
  surfaceMutedMore: '#DCC6F5',
  inputBackground: '#F6EFFD',
  inputBackgroundLogin: '#F6EFFD',
  navigationBackground: '#350157',

  // ---------- The blue header ----------
  header: '#22033A',
  onHeader: '#FCE7E7',
  onHeaderMuted: '#E3CDEB',
  onHeaderMutedLogo: '#E3CDEB',
  onHeaderMutedChat: '#E3CDEB',
  headerButton: 'rgba(252,231,231,0.18)',
  headerButtonLogin: 'rgba(252,231,231,0.20)',
  headerControl: '#4A1A73',
  headerControlChat: '#4A1A73',

  // ---------- NYIT blue: actions and highlights ----------
  primary: '#C9A3F0',
  onPrimary: '#350157',
  textAccent: '#D7B8FF',
  primaryTint: '#F6EFFD',
  primaryTintProfile: '#F6EFFD',
  primaryTintBadge: '#F6EFFD',
  primaryTintDate: '#F6EFFD',
  primaryTintChat: '#F6EFFD',
  tagBackground: '#F6EFFD',
  primarySurface: '#DCC6F5',
  primarySurfaceReply: '#E8DAF9',
  primaryBorder: '#B79BD9',
  primaryBorderReply: '#C9B2E6',
  primaryBorderStrong: '#FCE7E7',

  // ---------- Text ----------
  text: '#FCE7E7',
  textLabel: '#FCE7E7',
  textChip: '#350157',
  textInput: '#350157',
  textTabInactive: '#000000',
  textSecondary: '#EBDDF5',
  textMuted: '#CDB8E6',
  textMutedProfile: '#5B3F7A',
  textMutedChat: '#CDB8E6',
  textMutedChatTime: '#B79BD9',
  textMutedAnnouncements: '#CDB8E6',
  textMutedIcon: '#5E4A7A',
  placeholder: '#B79BD9',
  placeholderForm: '#B79BD9',
  textDisabled: '#7A5A9E',

  // ---------- Borders and lines ----------
  border: '#55307A',
  borderProfile: '#55307A',
  borderChat: '#55307A',
  borderAnnouncements: '#55307A',
  borderMore: '#B79BD9',
  borderLogin: '#B79BD9',
  borderStrong: '#B79BD9',
  borderStrongProfile: '#680081',
  borderStrongLeave: '#680081',
  tabBarBorder: '#B79BD9',

  // ---------- Errors and destructive actions ----------
  error: '#FF9AB0',
  errorProfile: '#8E1A3C',
  danger: '#FF9AB0',
  onDanger: '#350157',
  dangerBackground: '#FFE0E7',
  dangerAnnouncements: '#FF9AB0',

  // ---------- Status badges ----------
  success: '#11633A',
  successBackground: '#DDF8E8',
  successBackgroundLogin: '#E6F4EA',
  successSurface: '#E6F4EA',
  successBorder: '#BFE6CF',
  warning: '#7A4A00',
  warningBackground: '#FFF1D6',
  neutral: '#4A4D57',

  // ---------- Kudos ----------
  kudos: '#6B4E00',
  kudosBackground: '#FFF6D9',
  kudosSurface: '#FFF8E1',

  // ---------- On cards and other surfaces ----------
  textOnSurface: '#350157',
  textLabelOnSurface: '#350157',
  textSecondaryOnSurface: '#4A2A6E',
  textMutedOnSurface: '#5B3F7A',
  textAccentOnSurface: '#680081',
  primaryOnSurface: '#680081',
  onPrimaryOnSurface: '#FFFFFF',
  borderOnSurface: '#B79BD9',
  borderStrongOnSurface: '#680081',
  placeholderOnSurface: '#5E4A7A',
  placeholderFormOnSurface: '#5E4A7A',
  errorOnSurface: '#8E1A3C', // same deep rose as errorProfile; the light `error` pink disappears on lilac
  textFilterIcon: '#350157',

  // ---------- Switches ----------
  switchTrackOn: '#C9A3F0',
  switchTrackOff: '#6A4A8E',
  switchThumb: '#FCE7E7',
  switchTrackOnOnSurface: '#680081',
  switchTrackOffOnSurface: '#A98CCB',
  switchThumbOnSurface: '#FFFFFF',

  // ---------- Shadows and dimming ----------
  shadow: '#000000',
  backdrop: 'rgba(12,1,30,0.60)',

  // ---------- Startup splash (phones only) ----------
  splashBackground: '#208AEF',
  splashIconTop: '#3C9FFE',
  splashIconBottom: '#0274DF',
};

/** The themes in Settings → Theme ("Use device setting" picks light or dark). */
export type ThemeName = 'light' | 'dark' | 'nyit' | 'cosmo';

/** Every theme's colors, and whether its page is dark (for the navigation library, the browser, etc.). */
export const Themes: Record<ThemeName, { colors: ThemeColors; dark: boolean }> = {
  light: { colors: LightColors, dark: false },
  dark: { colors: DarkColors, dark: true },
  nyit: { colors: NyitColors, dark: true },
  cosmo: { colors: CosmoColors, dark: true },
};
