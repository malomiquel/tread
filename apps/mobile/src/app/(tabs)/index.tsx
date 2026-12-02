import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter, useScrollToTop } from "expo-router";
import { useCallback, useState, useRef } from "react";
import { Alert, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Chip } from "@/components/Chip";
import { ChoiceSheet } from "@/components/ChoiceSheet";
import { EmptyState } from "@/components/EmptyState";
import { LoadError } from "@/components/LoadError";
import { HeaderButton } from "@/components/HeaderButton";
import { NoMatch } from "@/components/NoMatch";
import { RunShape } from "@/components/RunShape";
import { SectionHeader } from "@/components/SectionHeader";
import { BannerTag, bannerText, SummaryBanner } from "@/components/SummaryBanner";
import { Segmented } from "@/components/Segmented";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { TrainingCalendar } from "@/components/TrainingCalendar";
import { deleteRun, listRuns, planSessionOfRun, type Run } from "@/lib/db";
import { activityName, countedSport, heldTypes, ofSport, sportOf, tagName, type ActivityType } from "@tread/core/activity";
import { importRunFiles } from "@/lib/files";
import { formatDate, formatDistance, formatDuration, formatPace, formatSpeed } from "@tread/core/format";
import { forgetRunInHealth } from "@/lib/health";
import { defineStrings, intlLocale, plural, useStrings } from "@tread/core/i18n";
import { useTabBarSpace } from "@/lib/layout";
import { kindName, sessionKind } from "@tread/core/plan";
import { cardsOf, type Rarity } from "@tread/core/card";
import { byMonth, monthSummary, type MonthGroup } from "@tread/core/stats";
import { colors, font } from "@/lib/theme";
import { distanceUnit, paceUnit, speedUnit } from "@tread/core/units";
import { chooseSession } from "@/lib/tracker";
import { formatTemperature, weatherIcon } from "@/lib/weather";

const historyStrings = defineStrings({
  fr: {
    cardChip: { rare: "Carte rare", exceptional: "Carte exceptionnelle" } as Record<"rare" | "exceptional", string>,
    title: "Historique",
    summary: (count: number, km: string) => `${plural(count, "course", "courses")} · ${km} ${distanceUnit()} au total`,
    rides: (count: number) => ` · ${plural(count, "sortie vélo", "sorties vélo")}`,
    importDone: "Import terminé",
    importFailed: "Import impossible",
    unexpectedError: "Erreur inattendue.",
    deleteTitle: "Supprimer cette course ?",
    defaultRunName: "Course",
    deleteBody: "Ses points GPS seront effacés et l'action est définitive.",
    deleteLinked: " La séance correspondante redeviendra à faire dans ton programme.",
    cancel: "Annuler",
    delete: "Supprimer",
    runNow: "Courir maintenant",
    runNowDetail: "Une sortie libre, avec une séance ou un parcours si tu veux.",
    importing: "Import…",
    importFromApp: "Importer depuis une autre app",
    importShort: "Importer",
    list: "Liste",
    monthRecap: "Récap du mois, à partager",
    calendar: "Calendrier",
    add: "Ajouter",
    addTitle: "Ajouter une course",
    addByHand: "Saisir à la main",
    addFiles: "Importer des fichiers GPX",
    byHand: "Saisir une course",
    byHandHint: "Sur tapis, ou sortie sans téléphone : distance et temps.",
    importHint: "Depuis Strava, Garmin ou une montre, en fichiers GPX.",
    thisRun: "cette course",
    thisMonth: "Ce mois-ci",
    monthRuns: (count: number, time: string) => `${plural(count, "course", "courses")} · ${time}`,
    nothingYet: "Pas encore de course ce mois-ci",
    lastMonth: (month: string, km: string) => `${month} : ${km} ${distanceUnit()}`,
    monthTotal: (km: string, count: number, ride: boolean) =>
      `${km} ${distanceUnit()} · ${ride ? plural(count, "sortie vélo", "sorties vélo") : plural(count, "course", "courses")}`,
    noMatch: (type: string) => `Aucune sortie « ${type} » pour l'instant.`,
    allOutings: "Toutes les sorties",
    whichOutings: "Quelles sorties",
    showing: (name: string) => `Sorties affichées : ${name}`,
    outings: (count: number) => plural(count, "sortie", "sorties"),
  },
  en: {
    cardChip: { rare: "Rare card", exceptional: "Exceptional card" },
    title: "History",
    summary: (count: number, km: string) => `${plural(count, "run", "runs")} · ${km} ${distanceUnit()} in total`,
    rides: (count: number) => ` · ${plural(count, "ride", "rides")}`,
    importDone: "Import complete",
    importFailed: "Import failed",
    unexpectedError: "Unexpected error.",
    deleteTitle: "Delete this run?",
    defaultRunName: "Run",
    deleteBody: "Its GPS points will be erased, and this cannot be undone.",
    deleteLinked: " The matching session will be back on your training plan.",
    cancel: "Cancel",
    delete: "Delete",
    runNow: "Run now",
    runNowDetail: "A free run, with a session or a route if you like.",
    importing: "Importing…",
    importFromApp: "Import from another app",
    importShort: "Import",
    list: "List",
    monthRecap: "This month's recap, to share",
    calendar: "Calendar",
    add: "Add",
    addTitle: "Add a run",
    addByHand: "Enter by hand",
    addFiles: "Import GPX files",
    byHand: "Enter a run",
    byHandHint: "Treadmill, or a run without your phone: distance and time.",
    importHint: "From Strava, Garmin or a watch, as GPX files.",
    thisRun: "this run",
    thisMonth: "This month",
    monthRuns: (count: number, time: string) => `${plural(count, "run", "runs")} · ${time}`,
    nothingYet: "No runs this month yet",
    lastMonth: (month: string, km: string) => `${month}: ${km} ${distanceUnit()}`,
    monthTotal: (km: string, count: number, ride: boolean) =>
      `${km} ${distanceUnit()} · ${ride ? plural(count, "ride", "rides") : plural(count, "run", "runs")}`,
    noMatch: (type: string) => `No “${type}” outings yet.`,
    allOutings: "All outings",
    whichOutings: "Which outings",
    showing: (name: string) => `Outings shown: ${name}`,
    outings: (count: number) => plural(count, "outing", "outings"),
  },
});

export default function HistoryScreen() {
  /**
   * Tapping the section you are already in walks back to the top.
   *
   * The navigator emits a press even when the tab is already the one showing,
   * and this hook is what listens for it. Without it that tap does nothing at
   * all, which reads as the app having missed the finger rather than as
   * having nothing to do.
   */
  const s = useStrings(historyStrings);
  const list = useRef<SectionList<Run, MonthGroup<Run>>>(null);
  useScrollToTop(list);

  const [runs, setRuns] = useState<Run[] | null>(null);
  /** When the list was read: the month banner is about that moment. */
  const [readAt, setReadAt] = useState(() => Date.now());
  const router = useRouter();
  const tabBarSpace = useTabBarSpace();
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<"list" | "calendar">("list");
  /** The one type of outing shown, or every type. */
  const [only, setOnly] = useState<ActivityType | null>(null);
  const [choosingType, setChoosingType] = useState(false);

  /**
   * True when the history could not be read. A failed read keeps whatever
   * list was already on screen, and is only shown when there is none: it is
   * never mistaken for an empty history.
   */
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => listRuns()
    .then((rows) => {
      setRuns(rows);
      setFailed(false);
      setReadAt(Date.now());
    })
    .catch(() => setFailed(true)), []);

  // Reload whenever the tab regains focus: a run may have just finished.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listRuns()
        .then((rows) => {
          if (!active) return;
          setRuns(rows);
          setFailed(false);
          setReadAt(Date.now());
        })
        .catch(() => {
          if (active) setFailed(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  /**
   * The row leaves the list at once, then the database catches up. Waiting for
   * the write would leave the row sitting there after the tap, which reads as
   * a broken button.
   */
  async function remove(run: Run) {
    setRuns((current) => (current ?? []).filter((item) => item.id !== run.id));
    try {
      // Removes the copy in Apple Health too, so that throwing a run away here
      // does not leave a ghost of it there. Best effort, and silent.
      await forgetRunInHealth(run);
      await deleteRun(run.id);
    } catch {
      // The delete failed, so put the run back rather than pretend otherwise.
      await reload();
    }
  }

  /**
   * Runs from another app, offered where it matters most: on an empty
   * history, to somebody who did not start running the day they installed
   * this one. Also in Réglages › Données, for later.
   */
  async function importGpx() {
    if (importing) return;
    setImporting(true);
    try {
      const summary = await importRunFiles();
      if (summary === null) return;
      await reload();
      Alert.alert(historyStrings().importDone, summary);
    } catch (cause) {
      const text = historyStrings();
      Alert.alert(text.importFailed, cause instanceof Error ? cause.message : text.unexpectedError);
    } finally {
      setImporting(false);
    }
  }

  // Rides are listed with the runs but counted apart: the totals here are a
  // runner's, and a ride's kilometres would inflate every one of them.
  const onFoot = ofSport(runs ?? []);
  const rides = (runs?.length ?? 0) - onFoot.length;
  const totalM = onFoot.reduce((total, run) => total + run.distanceM, 0);

  // One type at a time; a history of one type has nothing to filter.
  const chipTypes = heldTypes(runs ?? [], only);
  const filterable = chipTypes.length > 1;
  const shown = only ? (runs ?? []).filter((run) => run.activity === only) : runs ?? [];
  const counted = countedSport(only);
  const noMatch = only !== null && shown.length === 0;
  const sections = byMonth(shown).map((group) => ({ ...group, data: group.runs }));
  // Each run's card, so the ones worth keeping stand out in the list.
  const cards = cardsOf(runs ?? []);

  /**
   * Arm the deletion, and find out what else it would take with it.
   *
   * Asked here rather than in the dialog because the answer decides what the
   * dialog says, and a warning that appears a moment after the question is a
   * warning nobody reads.
   */
  async function askDelete(run: Run) {
    // Asked before the alert rather than after it, so the warning is complete
    // the first time anybody reads it.
    const linked = await planSessionOfRun(run.id).catch(() => null);
    const text = historyStrings();
    Alert.alert(
      text.deleteTitle,
      `${run.name ?? text.defaultRunName}, ${formatDistance(run.distanceM)} ${distanceUnit()}. `
      + text.deleteBody
      + (linked ? text.deleteLinked : ""),
      [
        { text: text.cancel, style: "cancel" },
        { text: text.delete, style: "destructive", onPress: () => void remove(run) },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* The page arrives rather than appearing: coming from a screen that
          just slid its own furniture away, a list that simply exists in the
          next frame reads as a cut. */}
      {/* A plain view. The tab itself cross-fades this screen in, and a
          second opacity animation on top of that one was not a second effect
          but a second chance to fail: when the inner fade did not run to
          completion the screen stayed at zero, which is the white page that
          appeared on some tab changes and not others. */}
      <View style={styles.fill}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{s.title}</Text>
          {runs && runs.length > 0 && (
            <Text style={styles.subtitle}>
              {s.summary(onFoot.length, formatDistance(totalM))}
              {rides > 0 ? s.rides(rides) : ""}
            </Text>
          )}
        </View>
        {/* Runs from another app, once there already are some here. Said in
            words, like the routes' "New": an arrow on its own read as
            "download" to everybody but whoever drew it. On an empty history
            the import card below does this job instead. */}
        {runs && runs.length > 0 ? (
          <HeaderButton
            icon="add"
            label={s.add}
            accessibilityLabel={s.addTitle}
            busy={importing}
            onPress={() => Alert.alert(s.addTitle, undefined, [
              { text: s.addByHand, onPress: () => router.push("/run/add") },
              { text: s.addFiles, onPress: () => void importGpx() },
              { text: s.cancel, style: "cancel" },
            ])}
          />
        ) : null}
      </View>

      {/* One row of controls under the title: which outings on the left,
          as one chip that opens a choice, and how to read them on the
          right. Two stacked rows of controls read as two toolbars. */}
      {runs && runs.length > 0 ? (
        <View style={styles.toolbar}>
          {filterable ? (
            <Chip
              label={only ? activityName(only) : s.allOutings}
              on={only !== null}
              menu
              role="button"
              accessibilityLabel={s.showing(only ? activityName(only) : s.allOutings)}
              onPress={() => setChoosingType(true)}
            />
          ) : null}
          <View style={styles.toolbarGap} />
          <Segmented
            compact
            options={[{ value: "list", label: s.list }, { value: "calendar", label: s.calendar }]}
            value={view}
            onChange={setView}
          />
        </View>
      ) : null}

      <ChoiceSheet<ActivityType | null>
        visible={choosingType}
        title={s.whichOutings}
        selected={only}
        choices={[
          { value: null, label: s.allOutings, detail: s.outings(runs?.length ?? 0) },
          ...chipTypes.map((type) => ({
            value: type,
            label: activityName(type),
            detail: s.outings((runs ?? []).filter((run) => run.activity === type).length),
          })),
        ]}
        onChoose={setOnly}
        onClose={() => setChoosingType(false)}
      />

      {view === "calendar" && runs && runs.length > 0 ? (
        noMatch ? <NoMatch message={s.noMatch(activityName(only))} onShowAll={() => setOnly(null)} /> : (
        <TrainingCalendar
          runs={ofSport(shown, counted)}
          // Every type shown: the rides appear too, as rings that count in no total.
          aside={only === null ? shown.filter((run) => sportOf(run.activity) !== counted) : undefined}
          now={readAt}
          bottomSpace={tabBarSpace + 60}
          onOpenRun={(id) => router.push({ pathname: "/run/[id]", params: { id: String(id) } })}
        />
        )
      ) : (
      <SectionList
        ref={list}
        sections={sections}
        keyExtractor={(run) => String(run.id)}
        stickySectionHeadersEnabled
        // Room for the bar and for the button floating above it, so the last
        // run in the list is never sitting underneath either of them.
        contentContainerStyle={{ paddingBottom: tabBarSpace + 60 }}
        ListHeaderComponent={
          runs && runs.length > 0 ? <MonthBanner runs={runs} now={readAt} /> : null
        }
        ListEmptyComponent={
          runs === null ? (failed ? <LoadError onRetry={() => void reload()} /> : null) : noMatch ? (
            <NoMatch message={s.noMatch(activityName(only))} onShowAll={() => setOnly(null)} />
          ) : (
            <EmptyState
              actions={[
                {
                  icon: "play",
                  title: s.runNow,
                  detail: s.runNowDetail,
                  primary: true,
                  onPress: () => {
                    chooseSession(null);
                    router.push("/record");
                  },
                },
                {
                  icon: "download-outline",
                  title: importing ? s.importing : s.importFromApp,
                  detail: s.importHint,
                  busy: importing,
                  onPress: () => void importGpx(),
                },
                {
                  icon: "create-outline",
                  title: s.byHand,
                  detail: s.byHandHint,
                  onPress: () => router.push("/run/add"),
                },
              ]}
            />
          )
        }
        renderSectionHeader={({ section }) => {
          const summed = ofSport(section.runs, counted);
          return (
            <SectionHeader
              title={monthName(section.start, readAt)}
              aside={s.monthTotal(
                formatDistance(summed.reduce((total, run) => total + run.distanceM, 0)),
                summed.length,
                counted === "cycling",
              )}
            />
          );
        }}
        renderItem={({ item, index }) => (
          <SwipeToDelete label={item.name ?? s.thisRun} onDelete={() => void askDelete(item)}>
            <RunRow
              run={item}
              first={index === 0}
              rarity={cards.get(item.id)?.rarity ?? null}
              onPress={() => router.push({ pathname: "/run/[id]", params: { id: String(item.id) } })}
            />
          </SwipeToDelete>
        )}
      />
      )}
      </View>
    </SafeAreaView>
  );
}

/** "Septembre", or "Septembre 2025" once it is not this year's. */
function monthName(start: number, now: number): string {
  const date = new Date(start);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const name = date.toLocaleDateString(intlLocale(), sameYear ? { month: "long" } : { month: "long", year: "numeric" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * The month so far, in the app's colour, above everything else.
 *
 * The one place the history speaks before it lists: how far this month has
 * gone, and how that stands against the last one — which is the question a
 * runner opening their history is usually asking.
 */
function MonthBanner({ runs, now }: { runs: Run[]; now: number }) {
  const s = useStrings(historyStrings);
  const router = useRouter();
  const { current, previous } = monthSummary(ofSport(runs), now);
  return (
    <SummaryBanner
      label={s.thisMonth}
      value={current.runs > 0 ? formatDistance(current.distanceM) : "0"}
      unit={distanceUnit()}
      detail={current.runs > 0
        ? s.monthRuns(current.runs, formatDuration(current.durationS))
        : s.nothingYet}
      // The month on a picture to share, from the figure that sums it up.
      onPress={() => router.push({ pathname: "/recap", params: { kind: "month" } })}
      accessibilityLabel={s.monthRecap}
    >
      {previous.distanceM > 0 ? (
        <BannerTag>
          <Text style={bannerText.tag}>
            {s.lastMonth(monthName(previous.start, now), formatDistance(previous.distanceM))}
          </Text>
        </BannerTag>
      ) : null}
    </SummaryBanner>
  );
}

/**
 * One run: its shape, what it was, and how far.
 *
 * The shape on the left is what the eye finds first — people know their
 * loops by their outline. The weather and the session it followed sit under
 * the name as small marks of colour, there only when there is something to
 * say.
 */
function RunRow({ run, first, rarity, onPress }: {
  run: Run;
  first: boolean;
  /** The run's card: said in the row once it is rare or better. */
  rarity: Rarity | null;
  onPress: () => void;
}) {
  const s = useStrings(historyStrings);
  const kind = sessionKind(run.sessionId);
  const prized = rarity === "rare" || rarity === "exceptional" ? rarity : null;
  // What sets this outing apart, as marks: the type when it is not a plain
  // run, and a race tag, which is the one worth spotting in a long list.
  const typed = run.activity !== "run" ? activityName(run.activity) : null;
  const raced = kind !== "race" && run.tags.includes("race") ? tagName("race") : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <RunShape runId={run.id} track={`${run.startedAt}-${run.endedAt}`} ride={run.activity === "ride"} />
      <View style={[styles.rowBody, !first && styles.rowRule]}>
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>{run.name ?? formatDate(run.startedAt)}</Text>
          {/* Without a name the date is already the title; the line under
              it says how long instead of saying the date a second time. */}
          <Text style={styles.when} numberOfLines={1}>
            {run.name ? formatDate(run.startedAt) : formatDuration(run.durationS)}
          </Text>
          {run.weather || kind || typed || raced || prized ? (
            <View style={styles.marks}>
              {run.weather ? (
                <View style={styles.mark}>
                  <Ionicons
                    name={weatherIcon(run.weather.code, run.weather.day)}
                    size={13}
                    color={colors.muted}
                  />
                  <Text style={styles.markText}>{formatTemperature(run.weather.temperatureC)}</Text>
                </View>
              ) : null}
              {kind ? (
                <View style={[styles.chip, kind === "race" && styles.chipRace]}>
                  <Text style={[styles.chipText, kind === "race" && styles.chipRaceText]}>
                    {kindName(kind)}
                  </Text>
                </View>
              ) : null}
              {typed ? (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>{typed}</Text>
                </View>
              ) : null}
              {raced ? (
                <View style={[styles.chip, styles.chipRace]}>
                  <Text style={[styles.chipText, styles.chipRaceText]}>{raced}</Text>
                </View>
              ) : null}
              {/* The card, in words: filled for an exceptional one, as its
                  frame is on the card itself. */}
              {prized ? (
                <View style={[styles.chip, prized === "exceptional" && styles.chipCard]}>
                  <Text style={[styles.chipText, prized === "exceptional" && styles.chipCardText]}>
                    {s.cardChip[prized]}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={styles.figures}>
          <Text style={styles.distance}>
            {formatDistance(run.distanceM)}
            <Text style={styles.km}> {distanceUnit()}</Text>
          </Text>
          {/* A ride reads in speed, as every cyclist reads it. */}
          <Text style={styles.pace}>
            {run.activity === "ride"
              ? `${formatSpeed(run.durationS > 0 ? run.distanceM / run.durationS : 0)} ${speedUnit()}`
              : `${formatPace(run.avgPaceSKm)} ${paceUnit()}`}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const GUTTER = 20;

const styles = StyleSheet.create({

  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8,
    paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 14,
  },
  headerText: { flex: 1 },
  toolbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: GUTTER, paddingBottom: 12 },
  toolbarGap: { flex: 1 },
  title: { color: colors.text, fontSize: 38, fontFamily: font.bold, letterSpacing: -0.4, lineHeight: 42 },
  subtitle: { color: colors.subtle, fontFamily: font.regular, fontSize: 13.5, marginTop: 3 },


  row: {
    flexDirection: "row", alignItems: "center", gap: 14,
    paddingLeft: GUTTER,
    // Opaque on purpose: the delete action sits behind the row, and a
    // transparent background would let its red show through.
    backgroundColor: colors.background,
  },
  pressed: { backgroundColor: colors.sunken },
  // The rule starts after the shape, so the shapes read as one column.
  rowBody: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 12, paddingRight: GUTTER,
  },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 16.5, fontFamily: font.semibold, letterSpacing: -0.1 },
  when: { color: colors.subtle, fontSize: 12.5, fontFamily: font.regular },
  marks: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 },
  mark: { flexDirection: "row", alignItems: "center", gap: 3 },
  markText: { color: colors.muted, fontSize: 12, fontFamily: font.medium },
  chip: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8,
    backgroundColor: colors.accentSoft,
  },
  chipText: { color: colors.accent, fontSize: 11, fontFamily: font.semibold },
  chipRace: { backgroundColor: colors.warning },
  chipRaceText: { color: colors.accentText },
  chipCard: { backgroundColor: colors.accent },
  chipCardText: { color: colors.accentText },
  figures: { alignItems: "flex-end", gap: 1 },
  distance: {
    color: colors.text, fontSize: 24.5, fontFamily: font.semibold,
    letterSpacing: -0.4, fontVariant: ["tabular-nums"],
  },
  km: { color: colors.subtle, fontSize: 12.5, fontFamily: font.semibold, letterSpacing: 0 },
  pace: { color: colors.muted, fontSize: 12.5, fontFamily: font.medium, fontVariant: ["tabular-nums"] },
});
