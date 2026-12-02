import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { HoldButton } from "@/components/HoldButton";
import { LineChart } from "@/components/LineChart";
import { Panel } from "@/components/Panel";
import { RecordRow } from "@/components/RecordRow";
import { SectionHeader } from "@/components/SectionHeader";
import { RaceDateSheet } from "@/components/RaceDateSheet";
import { SettingRow } from "@/components/SettingRow";
import { SettingsGroup } from "@/components/SettingsGroup";
import { SummaryBanner } from "@/components/SummaryBanner";
import { forecastAt, weatherLabel, weatherLine, type Weather } from "@/lib/weather";
import { DropdownMenu } from "@/components/DropdownMenu";
import { deleteRoute, listRuns, readRoute, type Run } from "@/lib/db";
import { deleteArea } from "@/lib/offlineMap";
import { fetchElevation, lapsOf, planFor, readRacePlan, updateRacePlan } from "@/lib/racePlan";
import { getSettings, setRoute } from "@/lib/settings";
import { colors, font } from "@/lib/theme";
import { repeatProfile, type Elevation } from "@tread/core/elevation";
import { formatDistance, formatDuration, formatElevation, formatPace } from "@tread/core/format";
import { decimal, defineStrings, intlLocale, plural, useStrings } from "@tread/core/i18n";
import { daysUntil, goalVerdict, heatCost, type GoalVerdict } from "@tread/core/raceDay";
import { drawnLine, isLoop, MOST_LAPS, type StoredRoute } from "@tread/core/route";
import { estimateRouteTime } from "@tread/core/routeTime";
import { distanceUnit, elevationUnit, paceUnit, toDistanceUnits, unitLengthM } from "@tread/core/units";

const raceStrings = defineStrings({
  fr: {
    title: "Plan de course",
    goal: "Objectif",
    pace: "Allure moy.",
    distance: "Distance",
    gain: "D+",
    lede: "Ton temps réparti sur le parcours, pour un effort régulier : plus lent dans les montées, un peu plus vite ailleurs. Pendant la course, l'écran et la voix suivent ce plan.",
    slower: "Plus lent de 15 secondes",
    faster: "Plus rapide de 15 secondes",
    estimate: (time: string, low: string, high: string) => `D'après tes sorties : ${time} (${low} à ${high})`,
    noEstimate: "Pas assez de sorties récentes pour estimer ton temps.",
    verdict: {
      ambitious: "Ambitieux : plus vite que tes meilleurs jours récents.",
      realistic: "Réaliste : dans ce que tu cours en ce moment.",
      cautious: "Prudent : tu cours plus vite que ça en ce moment.",
    } satisfies Record<GoalVerdict, string>,
    profile: "Profil",
    flatProfile: "Profil indisponible pour l'instant : le plan est à allure régulière. Il sera recalculé dès que le téléphone aura du réseau.",
    splits: "Allure par kilomètre",
    splitsMile: "Allure par mile",
    climbs: "Montées",
    climbsAside: (count: number) => `${count}`,
    split: (n: number) => `Km ${n}`,
    splitMile: (n: number) => `Mile ${n}`,
    splitDetail: (grade: string, at: string) => `${grade} · passage ${at}`,
    flat: "plat",
    climb: (length: string, grade: string) => `${length} à ${grade}`,
    climbDetail: (from: string) => `à partir du ${from}`,
    climbCost: (seconds: number) => `+${seconds} s`,
    run: "Courir ce plan",
    missing: "Ce parcours n'existe plus.",
    raceDay: "Jour de course",
    pickDate: "Choisir",
    today: "Aujourd'hui",
    tomorrow: "Demain",
    inDays: (days: number) => `Dans ${plural(days, "jour", "jours")}`,
    noDateFooter: "Avec une date, la course apparaît dans tes courses à venir et reçoit sa météo seize jours avant.",
    forecastLater: "La météo du départ arrivera seize jours avant la course.",
    forecast: (line: string) => `Prévu au départ : ${line}.`,
    heat: (extra: string) => `Avec cette chaleur, compte environ ${extra} de plus sur ton objectif.`,
    laps: "Tours de la boucle",
    lapsValue: (laps: number) => `${laps} ×`,
    fewer: "Un tour de moins",
    more: "Un tour de plus",
    actions: "Actions sur la course",
    editCourse: "Modifier le parcours",
    changeDate: "Changer la date",
    removeRace: "Retirer de mes courses",
    deleteRace: "Supprimer",
    deleteTitle: "Supprimer cette course ?",
    deleteBody: "Le parcours, son plan et sa date disparaissent. Tes sorties ne sont pas touchées.",
    removeTitle: "Retirer de tes courses à venir ?",
    removeBody: "La date est retirée ; le parcours et ton objectif restent.",
    cancel: "Annuler",
    remove: "Retirer",
    deleteFailed: "Suppression impossible",
  },
  en: {
    title: "Race plan",
    goal: "Goal",
    pace: "Avg pace",
    distance: "Distance",
    gain: "Gain",
    lede: "Your time spread over the course for an even effort: slower on the climbs, a little quicker elsewhere. During the race, the screen and the voice follow this plan.",
    slower: "Slower by 15 seconds",
    faster: "Faster by 15 seconds",
    estimate: (time: string, low: string, high: string) => `From your runs: ${time} (${low} to ${high})`,
    noEstimate: "Not enough recent runs to estimate your time.",
    verdict: {
      ambitious: "Ambitious: faster than your best recent days.",
      realistic: "Realistic: within what you are running now.",
      cautious: "Cautious: you are running faster than that now.",
    },
    profile: "Profile",
    flatProfile: "Profile unavailable for now: the plan is an even pace. It will be worked out again once the phone has a signal.",
    splits: "Pace per kilometre",
    splitsMile: "Pace per mile",
    climbs: "Climbs",
    climbsAside: (count: number) => `${count}`,
    split: (n: number) => `Km ${n}`,
    splitMile: (n: number) => `Mile ${n}`,
    splitDetail: (grade: string, at: string) => `${grade} · at ${at}`,
    flat: "flat",
    climb: (length: string, grade: string) => `${length} at ${grade}`,
    climbDetail: (from: string) => `from ${from}`,
    climbCost: (seconds: number) => `+${seconds} s`,
    run: "Run this plan",
    missing: "This route no longer exists.",
    raceDay: "Race day",
    pickDate: "Choose",
    today: "Today",
    tomorrow: "Tomorrow",
    inDays: (days: number) => `In ${plural(days, "day", "days")}`,
    noDateFooter: "With a date, the race shows among your upcoming races and gets its weather sixteen days ahead.",
    forecastLater: "The weather for the start will come sixteen days before the race.",
    forecast: (line: string) => `Forecast for the start: ${line}.`,
    heat: (extra: string) => `In this heat, allow about ${extra} more than your goal.`,
    laps: "Laps of the loop",
    lapsValue: (laps: number) => `${laps} ×`,
    fewer: "One lap fewer",
    more: "One lap more",
    actions: "Race actions",
    editCourse: "Edit the course",
    changeDate: "Change the date",
    removeRace: "Remove from my races",
    deleteRace: "Delete",
    deleteTitle: "Delete this race?",
    deleteBody: "The course, its plan and its date go. Your runs are not touched.",
    removeTitle: "Remove from your upcoming races?",
    removeBody: "The date is removed; the course and your goal stay.",
    cancel: "Cancel",
    remove: "Remove",
    deleteFailed: "Couldn't delete",
  },
});

const GOAL_STEP_S = 15;
const percent = (grade: number) => `${grade > 0 ? "+" : ""}${decimal((grade * 100).toFixed(1))} %`;
const roundTo = (seconds: number, step: number) => Math.round(seconds / step) * step;

/**
 * A race on a route: the goal time, what the runner's recent outings say
 * about it, and the pace for every kilometre of the course.
 */
export default function RacePlanScreen() {
  const s = useStrings(raceStrings);
  const router = useRouter();
  // `pickDate`: arrived from "Add a race", so the date is asked straight away.
  const { id, pickDate } = useLocalSearchParams<{ id: string; pickDate?: string }>();
  const routeId = Number(id);

  const [route, setRouteData] = useState<StoredRoute | null>(null);
  const [missing, setMissing] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [laps, setLaps] = useState(1);
  const [elevation, setElevation] = useState<Elevation | null>(null);
  const [goalS, setGoalS] = useState<number | null>(null);
  const [date, setDate] = useState<number | null>(null);
  const [choosingDate, setChoosingDate] = useState(false);
  // Kept with the course and day it was asked for, so a change of either
  // hides it at once rather than showing the old start's weather.
  const [forecastFor, setForecastFor] = useState<{ key: string; weather: Weather } | null>(null);
  // The moment the page opened: the countdown counts from it.
  const [openedAt] = useState(() => Date.now());

  // Read again on every arrival: the course may have just been edited.
  const askedDate = useRef(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    void (async () => {
      const found = await readRoute(routeId);
      if (!active) return;
      if (!found) {
        setMissing(true);
        return;
      }
      setRouteData(found);
      const stored = await readRacePlan(routeId);
      let known = stored.elevation;
      // Asked once and kept, so the plan holds on a race morning without signal.
      if (!known) {
        known = await fetchElevation(found);
        if (known) await updateRacePlan(routeId, { elevation: known });
      }
      const history = await listRuns();
      const lapCount = lapsOf(found, stored);
      const guess = estimateRouteTime(history, found.distanceM * lapCount, (known?.gainM ?? 0) * lapCount);
      if (!active) return;
      setElevation(known);
      setRuns(history);
      setLaps(lapCount);
      setDate(stored.date);
      if (pickDate === "1" && stored.date === null && !askedDate.current) {
        askedDate.current = true;
        setChoosingDate(true);
      }
      // A first goal from the runner's own form, never a figure from nowhere.
      setGoalS(stored.goalS ?? (guess ? roundTo(guess.timeS, GOAL_STEP_S) : roundTo(found.distanceM * lapCount * 0.33, GOAL_STEP_S)));
    })();
    return () => {
      active = false;
    };
  }, [routeId, pickDate]));

  const changeGoal = (by: number) => {
    setGoalS((current) => {
      if (current === null) return current;
      const next = Math.max(GOAL_STEP_S * 8, current + by);
      void updateRacePlan(routeId, { goalS: next });
      return next;
    });
  };

  // The forecast for the start, once the race is within its reach.
  const forecastKey = route && date !== null ? `${route.id}:${date}` : null;
  const forecast = forecastFor !== null && forecastFor.key === forecastKey ? forecastFor.weather : null;
  useEffect(() => {
    const start = route ? drawnLine(route)[0] : undefined;
    if (date === null || !start || forecastKey === null) return;
    let active = true;
    forecastAt(start.lat, start.lng, date)
      .then((found) => {
        if (active && found) setForecastFor({ key: forecastKey, weather: found });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [route, date, forecastKey]);

  const keepDate = (next: number | null) => {
    setChoosingDate(false);
    setDate(next);
    void updateRacePlan(routeId, { date: next });
  };

  /**
   * Another lap changes the race, not the runner: the goal keeps its time
   * per lap, so the plan stays as ambitious as it was.
   */
  const changeLaps = (by: number) => {
    const next = Math.max(1, Math.min(MOST_LAPS, laps + by));
    if (next === laps) return;
    const goal = goalS === null ? null : roundTo((goalS * next) / laps, GOAL_STEP_S);
    setLaps(next);
    if (goal !== null) setGoalS(goal);
    void updateRacePlan(routeId, { laps: next, ...(goal !== null ? { goalS: goal } : {}) });
  };

  const removeFromRaces = () => {
    Alert.alert(s.removeTitle, s.removeBody, [
      { text: s.cancel, style: "cancel" },
      { text: s.remove, onPress: () => keepDate(null) },
    ]);
  };

  const deleteRace = () => {
    Alert.alert(s.deleteTitle, s.deleteBody, [
      { text: s.cancel, style: "cancel" },
      {
        text: s.deleteRace,
        style: "destructive",
        onPress: () => {
          // The running screen must not keep a route that no longer exists.
          if (getSettings().routeId === routeId) void setRoute(null);
          void deleteArea(routeId);
          deleteRoute(routeId)
            .then(() => router.back())
            .catch(() => Alert.alert(s.deleteFailed));
        },
      },
    ]);
  };

  const unitM = unitLengthM();
  const totalM = route ? route.distanceM * laps : 0;
  const estimate = useMemo(
    () => (route ? estimateRouteTime(runs, totalM, (elevation?.gainM ?? 0) * laps) : null),
    [route, runs, totalM, elevation, laps],
  );
  const plan = useMemo(
    () => (route && goalS !== null ? planFor(route, { goalS, elevation, laps }) : null),
    [route, goalS, elevation, laps],
  );

  if (missing) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: s.title }} />
        <Text style={styles.lede}>{s.missing}</Text>
      </View>
    );
  }
  if (!route || !plan || goalS === null) {
    return <View style={styles.screen}><Stack.Screen options={{ title: s.title }} /></View>;
  }

  const verdict = goalVerdict(goalS, estimate);
  const days = date === null ? null : daysUntil(date, openedAt);
  const countdown = days === null ? undefined : days <= 0 ? s.today : days === 1 ? s.tomorrow : s.inDays(days);
  const dateLabel = date === null
    ? s.pickDate
    : new Date(date).toLocaleString(intlLocale(), {
      weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
  const extraS = forecast ? Math.round((goalS * heatCost(forecast.feelsLikeC)) / 5) * 5 : 0;
  const dateFooter = date === null
    ? s.noDateFooter
    : forecast
      ? [
        s.forecast([weatherLabel(forecast.code), weatherLine(forecast)].filter(Boolean).join(" · ")),
        extraS >= 10 ? s.heat(formatDuration(extraS)) : null,
      ].filter(Boolean).join(" ")
      : s.forecastLater;
  const metric = unitM === 1000;
  const loop = isLoop(route);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: s.title,
          // What can be done to the race, behind one button, the delete last.
          headerRight: () => (
            <DropdownMenu
              accessibilityLabel={s.actions}
              items={[
                { key: "date", label: s.changeDate, icon: "calendar-outline", onPress: () => setChoosingDate(true) },
                {
                  key: "course", label: s.editCourse, icon: "create-outline",
                  onPress: () => router.push({ pathname: "/route/[id]", params: { id: String(route.id) } }),
                },
                ...(date !== null
                  ? [{ key: "remove", label: s.removeRace, icon: "remove-circle-outline" as const, onPress: removeFromRaces }]
                  : []),
                { key: "delete", label: s.deleteRace, icon: "trash-outline", destructive: true, onPress: deleteRace },
              ]}
            />
          ),
        }}
      />
      <Text style={styles.name} numberOfLines={2}>{route.name}</Text>

      <SummaryBanner
        label={s.goal}
        value={formatDuration(goalS)}
        detail={countdown}
        figures={[
          { value: formatPace(goalS / (totalM / 1000)), unit: paceUnit(), label: s.pace },
          { value: formatDistance(totalM), unit: distanceUnit(), label: s.distance },
          ...(elevation ? [{ value: formatElevation(elevation.gainM * laps), unit: elevationUnit(), label: s.gain }] : []),
        ]}
      />

      <Panel style={styles.panel}>
        <View style={styles.stepper}>
          <HoldButton label="−" accessibilityLabel={s.faster} onStep={() => changeGoal(-GOAL_STEP_S)} />
          <View style={styles.target}>
            <Text style={styles.targetValue}>{formatDuration(goalS)}</Text>
            <Text style={styles.targetDetail} numberOfLines={2}>
              {estimate
                ? s.estimate(formatDuration(estimate.timeS), formatDuration(estimate.lowS), formatDuration(estimate.highS))
                : s.noEstimate}
            </Text>
          </View>
          <HoldButton label="+" accessibilityLabel={s.slower} onStep={() => changeGoal(GOAL_STEP_S)} />
        </View>
        {/* Room kept for the verdict, so the page does not jump as it appears. */}
        <Text style={[styles.verdict, verdict === "ambitious" && styles.verdictWarn]} numberOfLines={2}>
          {verdict ? s.verdict[verdict] : " "}
        </Text>
      </Panel>

      <SettingsGroup footer={dateFooter}>
        <SettingRow icon="calendar-outline" label={s.raceDay} value={dateLabel} onPress={() => setChoosingDate(true)} />
        {loop ? (
          <SettingRow
            icon="repeat-outline"
            label={s.laps}
            right={(
              <View style={styles.lapStepper}>
                <HoldButton label="−" accessibilityLabel={s.fewer} onStep={() => changeLaps(-1)} disabled={laps <= 1} />
                <Text style={styles.lapValue}>{s.lapsValue(laps)}</Text>
                <HoldButton label="+" accessibilityLabel={s.more} onStep={() => changeLaps(1)} disabled={laps >= MOST_LAPS} />
              </View>
            )}
          />
        ) : null}
      </SettingsGroup>

      <Text style={styles.lede}>{s.lede}</Text>

      <SectionHeader title={s.profile} />
      {elevation ? (
        <View style={styles.chart}>
          <LineChart points={repeatProfile(elevation.profile, laps)} format={formatElevation} unit={elevationUnit()} />
        </View>
      ) : (
        <Text style={styles.lede}>{s.flatProfile}</Text>
      )}

      {plan.climbs.length > 0 ? (
        <>
          <SectionHeader title={s.climbs} aside={s.climbsAside(plan.climbs.length)} />
          {plan.climbs.map((climb, index) => (
            <RecordRow
              key={climb.fromM}
              first={index === 0}
              icon="trending-up"
              label={s.climb(`${formatDistance(climb.toM - climb.fromM)} ${distanceUnit()}`, percent(climb.grade))}
              detail={s.climbDetail(`${metric ? "km" : "mile"} ${decimal(toDistanceUnits(climb.fromM).toFixed(1))}`)}
              value={s.climbCost(climb.costS)}
            />
          ))}
        </>
      ) : null}

      <SectionHeader title={metric ? s.splits : s.splitsMile} />
      {plan.splits.map((split, index) => (
        <RecordRow
          key={split.fromM}
          first={index === 0}
          icon={split.grade >= 0.01 ? "trending-up" : split.grade <= -0.01 ? "trending-down" : "remove-outline"}
          label={metric ? s.split(index + 1) : s.splitMile(index + 1)}
          detail={s.splitDetail(Math.abs(split.grade) < 0.005 ? s.flat : percent(split.grade), formatDuration(split.atS))}
          value={`${formatPace(split.paceSKm)}${paceUnit()}`}
        />
      ))}

      <Button
        label={s.run}
        style={styles.run}
        onPress={() => {
          void setRoute(route.id);
          router.push("/record");
        }}
      />

      <RaceDateSheet visible={choosingDate} date={date} onKeep={keepDate} onClose={() => setChoosingDate(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingTop: 10, paddingBottom: 60 },
  name: {
    color: colors.text, fontSize: 24.5, fontFamily: font.bold, letterSpacing: -0.2,
    paddingHorizontal: 20, paddingBottom: 14,
  },
  panel: { marginTop: 12, paddingVertical: 16 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  target: { flex: 1, alignItems: "center" },
  targetValue: {
    color: colors.text, fontSize: 34, fontFamily: font.bold,
    letterSpacing: -0.3, fontVariant: ["tabular-nums"],
  },
  targetDetail: {
    color: colors.subtle, fontSize: 12, fontFamily: font.regular, textAlign: "center",
    minHeight: 38, fontVariant: ["tabular-nums"],
  },
  verdict: {
    color: colors.muted, fontSize: 13, fontFamily: font.regular, lineHeight: 18,
    textAlign: "center", marginTop: 8, minHeight: 40,
  },
  verdictWarn: { color: colors.warning },
  lede: {
    color: colors.muted, fontSize: 13.5, fontFamily: font.regular, lineHeight: 18,
    paddingHorizontal: 20, paddingTop: 14,
  },
  chart: { paddingHorizontal: 20 },
  lapStepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  lapValue: {
    color: colors.text, fontSize: 15.5, fontFamily: font.semibold, minWidth: 36, textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  run: { marginHorizontal: 20, marginTop: 24 },
});
