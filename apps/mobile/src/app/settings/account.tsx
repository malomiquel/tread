import { useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { Segmented } from "@/components/Segmented";
import { SettingRow } from "@/components/SettingRow";
import { SettingsGroup } from "@/components/SettingsGroup";
import { API_URL, authClient, forgetSync, lastSync, restoreFromAccount, syncNow, type SyncOutcome } from "@/lib/account";
import { listRuns } from "@/lib/db";
import { defineStrings, intlLocale, useStrings } from "@tread/core/i18n";
import { colors, font } from "@/lib/theme";

const MIN_PASSWORD = 10;

const accountStrings = defineStrings({
  fr: {
    lede: "Le même compte que sur le web : tes sorties, ton programme et tes parcours s'y retrouvent sur grand écran. L'app marche sans, et tout reste aussi sur ce téléphone.",
    signIn: "Se connecter",
    signUp: "Créer un compte",
    name: "Prénom",
    email: "Adresse e-mail",
    password: "Mot de passe",
    passwordHint: "Au moins 10 caractères.",
    forgot: "Mot de passe oublié",
    working: "Un instant…",
    failedTitle: "Connexion impossible",
    wrong: "Adresse ou mot de passe incorrect.",
    taken: "Impossible de créer un compte avec cette adresse. Essaie de te connecter.",
    tooShort: "Le mot de passe doit faire au moins 10 caractères.",
    tooMany: "Trop d'essais d'un coup. Attends une minute.",
    offline: "Le serveur ne répond pas. Vérifie ta connexion et réessaie.",
    account: "Compte",
    sync: "Envoyer maintenant",
    syncFooter: "L'envoi se fait tout seul après chaque course et quand tu quittes l'app, si quelque chose a changé.",
    never: "Jamais",
    web: "Voir sur le web",
    signOut: "Se déconnecter",
    synced: "Envoyé",
    syncDone: (added: number, updated: number) =>
      [added > 0 ? `${added} sortie${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}` : null,
        updated > 0 ? `${updated} à jour` : null].filter(Boolean).join(" · ") || "Rien de nouveau.",
    syncFailed: "L'envoi n'a pas abouti. Rien n'est perdu : tout est encore sur ce téléphone.",
    restore: "Récupérer depuis le compte",
    restoring: (runs: number) => `${runs} sortie${runs > 1 ? "s" : ""}…`,
    restoreFooter: "Pour un nouveau téléphone ou après une réinstallation. Ce qui est déjà ici reste tel quel ; le lien entre une sortie et son parcours ne revient pas.",
    restoreTitle: "Récupérer tes données",
    restoreAsk: "Tes sorties, ton programme, tes parcours, tes chaussures et tes réglages reviennent du compte sur ce téléphone. Rien de ce qui y est déjà n'est remplacé.",
    restoreGo: "Récupérer",
    cancel: "Annuler",
    offerTitle: "Ce téléphone est vide",
    offer: "Ton compte garde ton historique. Le récupérer ici ?",
    later: "Plus tard",
    restored: "Récupéré",
    restoreFailed: (added: number) => added > 0
      ? `${added} sortie${added > 1 ? "s" : ""} récupérée${added > 1 ? "s" : ""}, puis la connexion s'est coupée. Relance : seul ce qui manque sera ajouté.`
      : "La récupération n'a pas abouti. Vérifie ta connexion et réessaie.",
  },
  en: {
    lede: "The same account as on the web: your outings, plan and routes meet there on a large screen. The app works without it, and everything stays on this phone too.",
    signIn: "Sign in",
    signUp: "Create an account",
    name: "First name",
    email: "Email address",
    password: "Password",
    passwordHint: "At least 10 characters.",
    forgot: "Forgot password",
    working: "One moment…",
    failedTitle: "Cannot sign in",
    wrong: "Wrong address or password.",
    taken: "This address cannot be used for a new account. Try signing in.",
    tooShort: "The password needs at least 10 characters.",
    tooMany: "Too many tries at once. Wait a minute.",
    offline: "The server does not answer. Check your connection and try again.",
    account: "Account",
    sync: "Send now",
    syncFooter: "Sending happens by itself after every run and when you leave the app, if anything changed.",
    never: "Never",
    web: "See it on the web",
    signOut: "Sign out",
    synced: "Sent",
    syncDone: (added: number, updated: number) =>
      [added > 0 ? `${added} outing${added === 1 ? "" : "s"} added` : null,
        updated > 0 ? `${updated} up to date` : null].filter(Boolean).join(" · ") || "Nothing new.",
    syncFailed: "Sending did not go through. Nothing is lost: everything is still on this phone.",
    restore: "Restore from the account",
    restoring: (runs: number) => `${runs} outing${runs === 1 ? "" : "s"}…`,
    restoreFooter: "For a new phone or after reinstalling. What is already here stays as it is; which route an outing followed does not come back.",
    restoreTitle: "Restore your data",
    restoreAsk: "Your outings, plan, routes, shoes and settings come back from the account onto this phone. Nothing already here is replaced.",
    restoreGo: "Restore",
    cancel: "Cancel",
    offerTitle: "This phone is empty",
    offer: "Your account keeps your history. Bring it back here?",
    later: "Not now",
    restored: "Restored",
    restoreFailed: (added: number) => added > 0
      ? `${added} outing${added === 1 ? "" : "s"} restored, then the connection dropped. Try again: only what is missing will be added.`
      : "The restore did not go through. Check your connection and try again.",
  },
});

type Mode = "signIn" | "signUp";

/**
 * The Tread account, on the phone.
 *
 * Signed out: one form for both doors, a sign-in by default. Signed in: the
 * address, when this phone last sent its history, a way to send it now, and
 * the way out. Forgetting a password is done on the web, where the e-mail's
 * link leads.
 */
export default function AccountScreen() {
  const s = useStrings(accountStrings);
  const { data: session, isPending, refetch } = authClient.useSession();
  const [mode, setMode] = useState<Mode>("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  /** Outings come back so far, while a restore runs; null when none does. */
  const [restoring, setRestoring] = useState<number | null>(null);

  useFocusEffect(useCallback(() => {
    void lastSync().then((state) => setSyncedAt(state?.at ?? null));
  }, []));

  const report = (outcome: SyncOutcome) => {
    if (outcome.kind === "done") Alert.alert(s.synced, s.syncDone(outcome.result.added, outcome.result.updated));
    else if (outcome.kind === "failed") Alert.alert(s.synced, s.syncFailed);
  };

  async function submit() {
    // The keyboard's return key reaches here even while the button is greyed out.
    if (busy || !email.trim() || !password) return;
    if (password.length < MIN_PASSWORD) {
      Alert.alert(s.failedTitle, s.tooShort);
      return;
    }
    setBusy(true);
    try {
      const address = email.trim();
      const { error } = mode === "signUp"
        ? await authClient.signUp.email({ name: name.trim() || address.split("@")[0], email: address, password })
        : await authClient.signIn.email({ email: address, password });
      if (error) {
        Alert.alert(s.failedTitle, error.status === 429 ? s.tooMany : mode === "signUp" ? s.taken : s.wrong);
        return;
      }
      setPassword("");
      await refetch();
      // An empty phone signing in is most likely a new one, or a reinstall:
      // its history is offered back before anything is sent.
      let restored = false;
      if ((await listRuns()).length === 0) {
        const wanted = await new Promise<boolean>((resolve) => Alert.alert(s.offerTitle, s.offer, [
          { text: s.later, style: "cancel", onPress: () => resolve(false) },
          { text: s.restoreGo, onPress: () => resolve(true) },
        ]));
        if (wanted) restored = await restore();
      }
      // The first send, straight away: that is what signing in was for. All of
      // it, unless the account was just restored: those runs count as sent.
      setSyncing(true);
      const outcome = await syncNow(restored ? "now" : "fresh");
      setSyncing(false);
      void lastSync().then((state) => setSyncedAt(state?.at ?? null));
      report(outcome);
    } catch {
      Alert.alert(s.failedTitle, s.offline);
    } finally {
      setBusy(false);
    }
  }

  /** True when the account's history came back whole. */
  async function restore(): Promise<boolean> {
    setRestoring(0);
    const outcome = await restoreFromAccount(setRestoring);
    setRestoring(null);
    if (outcome.kind === "done") Alert.alert(s.restored, outcome.summary);
    else if (outcome.kind === "failed") Alert.alert(s.restoreTitle, s.restoreFailed(outcome.added));
    else await refetch();
    return outcome.kind === "done";
  }

  function askRestore() {
    Alert.alert(s.restoreTitle, s.restoreAsk, [
      { text: s.cancel, style: "cancel" },
      { text: s.restoreGo, onPress: () => void restore() },
    ]);
  }

  async function sendNow() {
    setSyncing(true);
    const outcome = await syncNow("now");
    setSyncing(false);
    setSyncedAt((await lastSync())?.at ?? null);
    report(outcome);
  }

  if (isPending) {
    return <View style={[styles.screen, styles.centre]}><ActivityIndicator color={colors.accent} /></View>;
  }

  if (session) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.lede}>{s.lede}</Text>
        <SettingsGroup title={s.account} footer={s.syncFooter}>
          <SettingRow icon="person-circle-outline" label={session.user.name} value={session.user.email} />
          <SettingRow
            icon="cloud-upload-outline"
            label={s.sync}
            value={syncedAt
              ? new Date(syncedAt).toLocaleString(intlLocale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
              : s.never}
            right={syncing ? <ActivityIndicator size="small" color={colors.accent} /> : undefined}
            onPress={syncing ? undefined : () => void sendNow()}
          />
          <SettingRow icon="globe-outline" label={s.web} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/history`)} />
        </SettingsGroup>
        <SettingsGroup footer={s.restoreFooter}>
          <SettingRow
            icon="cloud-download-outline"
            label={s.restore}
            value={restoring !== null ? s.restoring(restoring) : undefined}
            right={restoring !== null ? <ActivityIndicator size="small" color={colors.accent} /> : undefined}
            onPress={restoring !== null || syncing ? undefined : askRestore}
          />
        </SettingsGroup>
        <SettingsGroup>
          <SettingRow label={s.signOut} destructive onPress={() => void authClient.signOut().then(forgetSync).then(() => refetch())} />
        </SettingsGroup>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.lede}>{s.lede}</Text>
      <View style={styles.switcher}>
        <Segmented
          options={[{ value: "signIn", label: s.signIn }, { value: "signUp", label: s.signUp }]}
          value={mode}
          onChange={setMode}
        />
      </View>
      {mode === "signUp" ? (
        <SettingsGroup title={s.name}>
          <TextInput value={name} onChangeText={setName} style={styles.input} autoComplete="given-name"
            textContentType="givenName" accessibilityLabel={s.name} placeholderTextColor={colors.subtle} />
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={s.email}>
        <TextInput value={email} onChangeText={setEmail} style={styles.input} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" textContentType="emailAddress" accessibilityLabel={s.email} />
      </SettingsGroup>
      <SettingsGroup title={s.password} footer={mode === "signUp" ? s.passwordHint : undefined}>
        <TextInput value={password} onChangeText={setPassword} style={styles.input} secureTextEntry
          autoComplete={mode === "signUp" ? "new-password" : "current-password"}
          textContentType={mode === "signUp" ? "newPassword" : "password"} accessibilityLabel={s.password}
          returnKeyType="go" onSubmitEditing={() => void submit()} />
      </SettingsGroup>
      <View style={styles.actions}>
        <Button
          label={busy ? s.working : mode === "signUp" ? s.signUp : s.signIn}
          onPress={() => void submit()}
          disabled={busy || !email.trim() || !password}
        />
        {mode === "signIn" ? (
          <Button label={s.forgot} variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/forgot-password`)} />
        ) : null}
      </View>
    </ScrollView>
  );
}

const GUTTER = 20;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centre: { alignItems: "center", justifyContent: "center" },
  content: { paddingBottom: 48 },
  lede: {
    color: colors.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20,
    paddingHorizontal: GUTTER, paddingTop: 16,
  },
  switcher: { paddingHorizontal: GUTTER, paddingTop: 18 },
  input: { color: colors.text, fontSize: 15.5, fontFamily: font.semibold, paddingVertical: 13 },
  actions: { marginTop: 24, paddingHorizontal: 16, gap: 10 },
});
