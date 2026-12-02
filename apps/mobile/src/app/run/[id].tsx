import Ionicons from "@expo/vector-icons/Ionicons";
import { File, Paths } from "expo-file-system";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Button } from "@/components/Button";
import { Metric } from "@/components/Metric";
import { CardMapSource, type CardMapHandle } from "@/components/CardMapSource";
import { FeelSheet } from "@/components/FeelSheet";
import { RunMap } from "@/components/RunMap";
import { PlanAttachment } from "@/components/PlanAttachment";
import { LineChart } from "@/components/LineChart";
import { DropdownMenu, type MenuItem } from "@/components/DropdownMenu";
import { RunDetails } from "@/components/RunDetails";
import { canShareImage, ShareRunSheet } from "@/components/ShareRunSheet";
import { exertionName, type Exertion } from "@tread/core/plan";
import { deleteRun, effortRecords, listRuns, readRoute, readRun, routeRecords, type RouteRecord, renameRun, type Run, setRunExertion, setRunHeart, planSessionOfRun,
  saveRunAsRoute,
} from "@/lib/db";
import { CardBack, RunCard } from "@/components/RunCard";
import { PressableScale } from "@/components/PressableScale";
import { TiltCard } from "@/components/TiltCard";
import { cardHref } from "@/lib/cardStage";
import { cardsOf } from "@tread/core/card";
import { viewShot } from "@/lib/viewShot";
import { placeName } from "@/lib/location";
import { autoRouteName, routeFromLine, runLine } from "@tread/core/route";
import {
  autoName, formatDate, formatDistance, formatDuration, formatElevation, formatEnergy, formatPace, formatSpeed,
} from "@tread/core/format";
import { effortKm, elevationChangeM, elevationProfile, splits, topSpeedMs, type TrackPoint } from "@tread/core/geo";
import { gradeAdjustedPace } from "@tread/core/gradePace";
import { lapsOf, type Lap } from "@tread/core/laps";
import { pausedS, pausesOf } from "@tread/core/pauses";
import { findSession } from "@/lib/sessionLibrary";
import { effortName, sessionName, vmaFromBlocks, type RanBlock } from "@tread/core/workout";
import { gpxFileName, toGpx } from "@tread/core/gpx";
import { outingEnergyKcal } from "@tread/core/energy";
import { sportOf, type Sport } from "@tread/core/activity";
import {
  forgetRunInHealth, healthAvailable, readBodyMassKg, readRunBeats, readRunHeart, requestHealthAccess,
  sharingRefused, syncRunToHealth, healthStoreName,
} from "@/lib/health";
import { formatBpm, zoneName, type Beat, type Heart } from "@tread/core/heart";
import { bestEfforts, EFFORT_KEYS, effortName as distanceName } from "@tread/core/efforts";
import { heartSeries, paceSeries } from "@tread/core/charts";
import { hideEnds } from "@tread/core/privacy";
import { useSettings } from "@/lib/settings";
import { decimal, defineStrings, useStrings } from "@tread/core/i18n";
import { colors, floatingShadow, font } from "@/lib/theme";
import { distanceUnit, elevationUnit, paceUnit, speedUnit, unitLengthM } from "@tread/core/units";
import { pendingWeather } from "@/lib/tracker";
import { formatTemperature, formatWind, weatherIcon, weatherLabel, type Weather } from "@/lib/weather";

type Loaded = { run: Run; points: TrackPoint[] };

const runStrings = defineStrings({
  fr: {
    notFound: "Sortie introuvable.",
    shareUnavailable: "Partage indisponible",
    shareUnavailableBody: "Impossible d'ouvrir la feuille de partage sur cet appareil.",
    exportFailed: "Export impossible",
    unexpectedError: "Erreur inattendue.",
    deleteFailedTitle: "Suppression impossible",
    renameFailedTitle: "Nom non enregistré",
    renameFailed: "L'ancien nom est gardé. Réessaie dans un instant.",
    deleteFailed: "La sortie est toujours là. Réessaie dans un instant.",
    healthNothing: (store: string) => `${store} n'a rien reçu`,
    healthRefused: "Tread n'a pas le droit d'écrire tes courses. Tu peux le lui donner dans Réglages › Santé › Accès aux données › Tread.",
    healthFailed: "L'envoi a échoué. Réessaie dans un instant.",
    deleteTitle: { running: "Supprimer cette course ?", cycling: "Supprimer cette sortie vélo ?" } as Record<Sport, string>,
    deleteBody: "Ses points GPS seront effacés et l'action est définitive.",
    deletePlanNote: " La séance correspondante redeviendra à faire dans ton programme.",
    cancel: "Annuler",
    delete: "Supprimer",
    renameLabel: { running: "Renommer la course", cycling: "Renommer la sortie" } as Record<Sport, string>,
    untitled: "Sans nom",
    shareImageLabel: { running: "Partager la course en image", cycling: "Partager la sortie en image" } as Record<Sport, string>,
    distance: "Distance",
    duration: "Durée",
    avgPace: "Allure moyenne",
    gradePace: "Allure ajustée pente",
    elevationGain: "Dénivelé positif",
    elevationLoss: "Dénivelé négatif",
    effortKm: "Km-effort",
    bestSplit: (unit: string): string => (unit === "km" ? "Meilleur km" : "Meilleur mile"),
    avgSpeed: "Vitesse moyenne",
    topSpeed: "Vitesse max",
    speedChart: "Vitesse",
    estimatedCalories: "Calories estimées",
    cadence: "Cadence",
    stepsPerMin: "pas/min",
    weather: "Météo",
    feelsLike: (temperature: string) => `ressenti ${temperature}`,
    wind: "Vent",
    avgHeartRate: "FC moyenne",
    maxHeartRate: "FC max",
    heartZones: "Zones cardiaques",
    zoneNote: (bpm: number) => `Calculées sur une fréquence maximale de ${bpm} bpm, estimée à partir de ton âge. C'est une règle générale, pas une mesure : la tienne peut s'en écarter d'une dizaine de battements.`,
    feel: "Ressenti",
    done: "Terminer",
    edit: "Modifier",
    feelPrompt: "Comment c'était ? Deux séances dures d'affilée et ton programme s'allège.",
    profile: "Altitude",
    session: "Séance",
    bestEfforts: "Meilleures performances",
    paceChart: "Allure",
    heartChart: "Fréquence cardiaque",
    routeRecord: "nouveau record sur ce parcours",
    routeFirst: "premier passage sur ce parcours",
    routeBehind: (gap: string) => `+${gap} sur ton record`,
    record: "Record",
    splits: "Temps intermédiaires",
    card: "Carte",
    cardWaiting: "Ta carte t'attend",
    cardTurn: "Touche pour la retourner",
    cardSeen: "Ta carte",
    cardAgain: "Touche pour la revoir",
    shareCard: "Partager la carte",
    cardImageFailed: "Image impossible",
    vma: "VMA estimée",
    vmaDetail: "La vitesse que tes allures de fractionné prennent pour base.",
    laps: "Tours",
    lapName: (number: number) => `Tour ${number}`,
    lapRest: "Jusqu'à l'arrivée",
    fastestLap: "le plus rapide",
    totalTime: "Temps total",
    paused: (count: number) => `${count} pause${count > 1 ? "s" : ""}`,
    realPace: "Allure avec pauses",
    realSpeed: "Vitesse avec pauses",
    pauseAt: (distance: string) => `Au ${distance}`,
    pauseAfter: (time: string) => `après ${time} de course`,
    copiedToHealth: (store: string) => `Copiée dans ${store}`,
    importedFrom: (store: string, source: string) => `Importée depuis ${store} · ${source}`,
    sending: "Envoi…",
    addToHealth: (store: string) => `Ajouter à ${store}`,
    validate: "Valider",
    exporting: "Export…",
    exportGpx: "Exporter en GPX",
    manual: "Saisie à la main, sans tracé GPS",
    editRun: { running: "Modifier la course", cycling: "Modifier la sortie" } as Record<Sport, string>,
    actions: { running: "Plus d'actions sur cette course", cycling: "Plus d'actions sur cette sortie" } as Record<Sport, string>,
    saveAsRoute: "Enregistrer comme parcours",
    routeName: "Nom du parcours",
    routeNameHint: "Le nom sous lequel tu le retrouveras dans tes parcours.",
    routeSaved: "Parcours enregistré",
    routeSavedMessage: (name: string) => `« ${name} » est dans tes parcours. Cette course en est le premier passage : ce sera ton fantôme la prochaine fois.`,
    openRoute: "Voir le parcours",
    ok: "OK",
    routeFailed: "Parcours impossible à créer",
    routeFailedMessage: "Réessaie dans un instant.",
    runName: { running: "Nom de la course", cycling: "Nom de la sortie" } as Record<Sport, string>,
    save: "Enregistrer",
  },
  en: {
    notFound: "Outing not found.",
    shareUnavailable: "Sharing unavailable",
    shareUnavailableBody: "The share sheet can't be opened on this device.",
    exportFailed: "Couldn't export",
    unexpectedError: "Something went wrong.",
    deleteFailedTitle: "Couldn't delete",
    renameFailedTitle: "Name not saved",
    renameFailed: "The old name is kept. Try again in a moment.",
    deleteFailed: "The outing is still there. Try again in a moment.",
    healthNothing: (store: string) => `${store} received nothing`,
    healthRefused: "Tread isn't allowed to write your runs. You can allow it in Settings › Health › Data Access & Devices › Tread.",
    healthFailed: "Sending failed. Try again in a moment.",
    deleteTitle: { running: "Delete this run?", cycling: "Delete this ride?" },
    deleteBody: "Its GPS points will be erased, and this can't be undone.",
    deletePlanNote: " The matching session will be back on your training plan.",
    cancel: "Cancel",
    delete: "Delete",
    renameLabel: { running: "Rename the run", cycling: "Rename the ride" },
    untitled: "Untitled",
    shareImageLabel: { running: "Share the run as a picture", cycling: "Share the ride as a picture" },
    distance: "Distance",
    duration: "Duration",
    avgPace: "Average pace",
    gradePace: "Grade-adjusted pace",
    elevationGain: "Elevation gain",
    elevationLoss: "Elevation loss",
    effortKm: "Effort km",
    bestSplit: (unit: string): string => (unit === "km" ? "Best km" : "Best mile"),
    avgSpeed: "Average speed",
    topSpeed: "Top speed",
    speedChart: "Speed",
    estimatedCalories: "Estimated calories",
    cadence: "Cadence",
    stepsPerMin: "spm",
    weather: "Weather",
    feelsLike: (temperature: string) => `feels like ${temperature}`,
    wind: "Wind",
    avgHeartRate: "Avg heart rate",
    maxHeartRate: "Max heart rate",
    heartZones: "Heart rate zones",
    zoneNote: (bpm: number) => `Based on a maximum heart rate of ${bpm} bpm, estimated from your age. It's a rule of thumb, not a measurement: yours may be off by ten beats or so.`,
    feel: "How it felt",
    done: "Done",
    edit: "Edit",
    feelPrompt: "How did it feel? Two hard sessions in a row and your training plan eases off.",
    profile: "Elevation",
    session: "Session",
    bestEfforts: "Best efforts",
    paceChart: "Pace",
    heartChart: "Heart rate",
    routeRecord: "new best on this route",
    routeFirst: "first time on this route",
    routeBehind: (gap: string) => `+${gap} on your best`,
    record: "Record",
    splits: "Splits",
    card: "Card",
    cardWaiting: "Your card is waiting",
    cardTurn: "Tap to turn it over",
    cardSeen: "Your card",
    cardAgain: "Tap to see it again",
    shareCard: "Share the card",
    cardImageFailed: "Couldn't make the image",
    vma: "Estimated MAS",
    vmaDetail: "Maximal aerobic speed: what interval paces are set from.",
    laps: "Laps",
    lapName: (number: number) => `Lap ${number}`,
    lapRest: "To the finish",
    fastestLap: "fastest",
    totalTime: "Total time",
    paused: (count: number) => `${count} pause${count > 1 ? "s" : ""}`,
    realPace: "Pace with stops",
    realSpeed: "Speed with stops",
    pauseAt: (distance: string) => `At ${distance}`,
    pauseAfter: (time: string) => `after ${time} of running`,
    copiedToHealth: (store: string) => `Copied to ${store}`,
    importedFrom: (store: string, source: string) => `Imported from ${store} · ${source}`,
    sending: "Sending…",
    addToHealth: (store: string) => `Add to ${store}`,
    validate: "Done",
    exporting: "Exporting…",
    exportGpx: "Export as GPX",
    manual: "Entered by hand, with no GPS track",
    editRun: { running: "Edit run", cycling: "Edit ride" },
    actions: { running: "More actions on this run", cycling: "More actions on this ride" },
    saveAsRoute: "Save as a route",
    routeName: "Route name",
    routeNameHint: "The name you will find it under in your routes.",
    routeSaved: "Route saved",
    routeSavedMessage: (name: string) => `"${name}" is in your routes. This run is its first time round: it will be your ghost next time.`,
    openRoute: "See the route",
    ok: "OK",
    routeFailed: "Couldn't create the route",
    routeFailedMessage: "Try again in a moment.",
    runName: { running: "Run name", cycling: "Ride name" },
    save: "Save",
  },
});

/** One block of a session, as asked for and as run. */
function BlockRow({ block, rank }: { block: RanBlock; rank: number }) {
  const asked = block.targetMetres !== null
    ? `${block.targetMetres} m`
    : `${Math.round((block.targetSeconds ?? 0) / 60)} min`;
  const pace = block.distanceM > 0 ? (block.durationS / block.distanceM) * 1000 : null;
  const effort = block.effort === "fast" || block.effort === "steady";

  return (
    <View style={styles.block}>
      <Text style={[styles.blockRank, effort && styles.blockEffort]}>{rank}</Text>
      <View style={styles.blockText}>
        <Text style={[styles.blockName, effort && styles.blockEffort]}>
          {asked} {effortName(block.effort)}
        </Text>
        <Text style={styles.blockDone}>
          {formatDistance(block.distanceM)} {distanceUnit()} · {formatDuration(Math.round(block.durationS))}
        </Text>
      </View>
      <Text style={[styles.blockPace, effort && styles.blockEffort]}>{formatPace(pace)}</Text>
    </View>
  );
}

/**
 * One lap, laid out like a block of a session: its number, its distance and
 * time, its pace. The fastest full lap takes the accent, which is the one
 * thing anybody running repetitions looks for first.
 */
function LapRow({ lap, fastest, words }: {
  lap: Lap;
  fastest: boolean;
  words: { lapName: (number: number) => string; lapRest: string; fastestLap: string };
}) {
  return (
    <View style={styles.block}>
      <Text style={[styles.blockRank, fastest && styles.blockEffort]}>{lap.partial ? "·" : lap.number}</Text>
      <View style={styles.blockText}>
        <Text style={[styles.blockName, fastest && styles.blockEffort]}>
          {lap.partial ? words.lapRest : words.lapName(lap.number)}
          {fastest ? ` · ${words.fastestLap}` : ""}
        </Text>
        <Text style={styles.blockDone}>
          {formatDistance(lap.distanceM)} {distanceUnit()} · {formatDuration(Math.round(lap.durationS))}
        </Text>
      </View>
      <Text style={[styles.blockPace, fastest && styles.blockEffort]}>{formatPace(lap.paceSKm)}</Text>
    </View>
  );
}

/**
 * The five zones as bars, longest first in time rather than in effort.
 *
 * Drawn against the zone the run spent most in rather than against the run's
 * whole duration: an hour of endurance with two minutes at threshold would
 * otherwise show four empty bars and one full one, which says nothing about
 * the two minutes. Empty zones are dropped entirely — a row of zeros is a
 * form, not a reading.
 */
function Zones({ heart }: { heart: Heart }) {
  const longest = Math.max(...heart.zonesS, 1);
  return (
    <View style={styles.zones}>
      {heart.zonesS.map((seconds, zone) =>
        seconds > 0 ? (
          <View key={zone} style={styles.zoneRow}>
            <Text style={styles.zoneName} numberOfLines={1}>
              {`Z${zone + 1} ${zoneName(zone)}`}
            </Text>
            <View style={styles.zoneTrack}>
              <View style={[styles.zoneFill, { width: `${(seconds / longest) * 100}%` }]} />
            </View>
            <Text style={styles.zoneTime}>{formatDuration(seconds)}</Text>
          </View>
        ) : null)}
    </View>
  );
}

export default function RunDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const router = useRouter();
  const s = useStrings(runStrings);
  // undefined while loading, null when not found.
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const { privacyRadiusM, cardsSeenThrough } = useSettings();
  /** Which run holds the record over each distance, to mark this one's. */
  const [recordHolders, setRecordHolders] = useState<Record<string, number>>({});
  const [beats, setBeats] = useState<Beat[]>([]);
  /** The route this run covered, with that route's record, once read. */
  const [onRoute, setOnRoute] = useState<{ name: string; record: RouteRecord } | null>(null);
  const [renaming, setRenaming] = useState(false);
  /** The name being typed for a route made from this run, or null when not asked. */
  const [routeDraft, setRouteDraft] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [exporting, setExporting] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [hasHealth] = useState(healthAvailable);
  const [sharingImage, setSharingImage] = useState(false);
  /** Whether the exertion has been unlocked again on this visit. */
  const [editingFeel, setEditingFeel] = useState(false);
  /** The end-of-run question was put off with "Plus tard". */
  const [feelLater, setFeelLater] = useState(false);
  /** Set when this run is what ticked a session off a programme. */
  const [planLinked, setPlanLinked] = useState(false);
  const [cardMap, setCardMap] = useState<string | null>(null);
  /**
   * The reading for a run that has only just ended.
   *
   * It is fetched as the run is closed and stored a moment later, so this
   * screen — which opens in between — reads the run without it. Kept beside
   * the run rather than merged into it, because the two arrive in whichever
   * order they please and merging would have them overwrite each other.
   */
  const [lateWeather, setLateWeather] = useState<Weather | null>(null);
  // Energy needs a weight, and the app keeps none of its own.
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const cardMapSource = useRef<CardMapHandle>(null);
  /** Every run, since a card is dealt against the ones before it. */
  const [history, setHistory] = useState<Run[] | null>(null);
  const runCard = useRef<View>(null);
  const [sharingCard, setSharingCard] = useState(false);

  // Asked once, so the warning before deleting can say what else goes with it.
  useEffect(() => {
    let active = true;
    const runId = Number(id);
    if (Number.isFinite(runId)) {
      void planSessionOfRun(runId)
        .then((linked) => active && setPlanLinked(linked !== null))
        .catch(() => undefined);
    }
    return () => { active = false; };
  }, [id]);

  // Only ever has anything to wait for when arriving straight off a run.
  useEffect(() => {
    const waiting = pendingWeather(Number(id));
    if (!waiting) return;
    let active = true;
    void waiting.then((weather) => {
      if (active && weather) setLateWeather(weather);
    });
    return () => { active = false; };
  }, [id]);


  /**
   * Ask Health what this run's heart did, whenever the run has no answer yet.
   *
   * Asked here rather than as the run is closed, and asked again on every
   * visit until it answers, because the three things it depends on arrive at
   * their own pace: a watch syncs when it feels like it, permission may be
   * granted weeks later, and a run imported from a file was never asked at
   * all. A read costs nothing and returns nothing when there is nothing —
   * which is every run by anybody who does not wear a watch.
   */
  useEffect(() => {
    if (!data || data.run.heart !== null || data.run.endedAt === null) return;
    let active = true;
    void readRunHeart(data.run.startedAt, data.run.endedAt).then((found) => {
      if (!found || !active) return;
      setData((current) => (current ? { run: { ...current.run, heart: found }, points: current.points } : current));
      void setRunHeart(Number(id), found).catch(() => undefined);
    });
    return () => { active = false; };
  }, [data, id]);

  // Heart rate samples from Health, for the chart. Only a watch writes them,
  // so for most runs this stays empty and the chart is simply not drawn.
  const runStart = data?.run.startedAt ?? null;
  const runEnd = data?.run.endedAt ?? null;
  useEffect(() => {
    if (runStart === null || runEnd === null) return;
    let active = true;
    void readRunBeats(runStart, runEnd).then((found) => {
      if (active) setBeats(found);
    });
    return () => { active = false; };
  }, [runStart, runEnd]);

  // The route this run covered, and where it stands against that route's
  // record. Read once the run is known, since the run says which route.
  const coveredRouteId = data?.run.routeId ?? null;
  // A ride is read in speed, and compared only with other rides.
  const sport = sportOf(data?.run.activity ?? "run");
  useEffect(() => {
    if (coveredRouteId === null) return;
    let active = true;
    void Promise.all([readRoute(coveredRouteId), routeRecords(sport)])
      .then(([route, records]) => {
        const record = records.get(coveredRouteId);
        if (active && route && record) setOnRoute({ name: route.name, record });
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [coveredRouteId, sport]);

  // Read again each time the page comes back into view: an edited run
  // returns here with different figures.
  useFocusEffect(useCallback(() => {
    let active = true;
    void listRuns()
      .then((runs) => {
        if (active) setHistory(runs);
      })
      .catch(() => undefined);
    void effortRecords()
      .then((records) => {
        if (active) setRecordHolders(Object.fromEntries(records.map((record) => [record.key, record.run.id])));
      })
      .catch(() => undefined);
    void readBodyMassKg().then((weight) => {
      if (active) setWeightKg(weight);
    });
    readRun(Number(id))
      .then((loaded) => {
        if (active) setData(loaded);
      })
      .catch(() => {
        if (active) setData(null);
      });
    return () => {
      active = false;
    };
  }, [id]));

  if (data === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (data === null) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>{s.notFound}</Text>
      </View>
    );
  }

  const { run, points } = data;
  const riding = sport === "cycling";
  const weather = run.weather ?? lateWeather;
  const sky = weather === null ? null : [
    weatherLabel(weather.code),
    weather.precipitationMm >= 0.1
      ? `${decimal(weather.precipitationMm.toFixed(1))} mm`
      : null,
  ].filter(Boolean).join(" · ");
  const kilometres = splits(points, unitLengthM());
  const laps = lapsOf(run.laps, run.distanceM, run.durationS);
  // The stops, read back from the track: the duration above is time moving,
  // and the total beside it is what the clock on the wall said.
  const pauses = pausesOf(points);
  const stoppedS = pausedS(pauses);
  const vma = vmaFromBlocks(run.sessionId, run.blocks);
  // Only where the hills made a difference worth reading: on the flat it is
  // the pace again, and a second figure saying the same thing is noise.
  const gradePace = (run.elevationGainM ?? 0) >= 20 ? gradeAdjustedPace(points, run.durationS) : null;
  // What a hilly run asks of the legs: the way down as well as the way up,
  // and the distance the climb is worth (a kilometre per 100 m, as trail
  // races are rated). Read from the track, so only where there is one and
  // the hills were real.
  const hilly = !riding && (run.elevationGainM ?? 0) >= 20 && points.length > 1;
  const descentM = hilly ? elevationChangeM(points).lossM : null;
  const effort = hilly ? effortKm(run.distanceM, run.elevationGainM ?? 0) : null;
  const showGradePace = !riding && gradePace !== null && run.avgPaceSKm !== null && Math.abs(gradePace - run.avgPaceSKm) >= 3;
  // Only worth pointing out among two full laps or more.
  const fullLaps = laps.filter((lap) => !lap.partial && lap.paceSKm !== null);
  const fastestLap = fullLaps.length > 1
    ? fullLaps.reduce((best, lap) => ((lap.paceSKm ?? Infinity) < (best.paceSKm ?? Infinity) ? lap : best)).number
    : null;
  // What leaves the phone on a picture or a GIF: the track without the
  // stretch around its start and finish, which is usually a front door.
  const sharedPoints = hideEnds(points, privacyRadiusM);
  const paceLine = paceSeries(points);
  const speedLine = riding ? paceLine.map((point) => ({ ...point, value: 1000 / point.value })) : [];
  const avgSpeedMs = run.durationS > 0 ? run.distanceM / run.durationS : 0;
  const topSpeed = riding ? topSpeedMs(points) : null;
  const heartLine = heartSeries(beats, points);
  // Worked out here for a run the background pass has not reached yet.
  const efforts = riding ? {} : run.bestEfforts ?? bestEfforts(points);
  const runEfforts = EFFORT_KEYS
    .filter((key) => efforts[key] !== undefined)
    .map((key) => [key, efforts[key]] as const);
  const profile = elevationProfile(points);
  const plannedSession = findSession(run.sessionId);

  /**
   * Close a run that was just finished, and land where it came from.
   *
   * Arriving here straight off a run left the back button as the only way
   * out, and back meant the running screen — the one place nobody wants to
   * be once they have stopped. The whole stack is dismissed rather than
   * popped, so the run screen does not flash past on the way.
   */
  /**
   * Whether the exertion may still be changed.
   *
   * Open while the run is being closed, open again on request, and always
   * open while the question has never been answered — an old run nobody
   * rated is not a settled one.
   */
  const canEditFeel = from !== undefined || editingFeel || run.exertion === null;

  function validate() {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(from === "plan" ? "/plan" : "/");
  }
  const fastest = kilometres
    .filter((split) => !split.partial)
    .reduce<number | null>((best, split) => (best === null || split.durationS < best ? split.durationS : best), null);
  const fullCount = kilometres.filter((split) => !split.partial).length;
  // The fastest split as a pace per kilometre, which is what every other pace
  // on this screen is and what the formatter converts: a split in miles is a
  // mile's time, not a kilometre's.
  const fastestPaceSKm = fastest === null ? null : fastest / (unitLengthM() / 1000);
  // Null until Health has answered, and null for good if it has no weight on
  // file: an invented figure would be worse than a missing one.
  const energyKcal = weightKg === null ? null : outingEnergyKcal(run.activity, run.distanceM, run.durationS, weightKg);
  // The figures that follow the map, when the run has any.
  const hasMoreFigures = (descentM !== null && effort !== null) || energyKcal !== null
    || run.cadenceSpm !== null || showGradePace || weather !== null || run.heart !== null;

  /**
   * Writes the run as GPX into the cache and hands it to the share sheet.
   * The cache is the right home: the system reclaims it on its own, and the
   * file only needs to survive long enough to be shared.
   */
  /**
   * Everything that can be done to this run, from one button at the top of
   * the page. They used to be a row of buttons under the splits, four abreast
   * with their words broken over five lines, at the one place on the page
   * nobody scrolls to on purpose.
   */
  const actions: MenuItem[] = [
    ...(points.length > 1 && run.routeId === null
      ? [{
        key: "route", label: s.saveAsRoute, icon: "map-outline" as const,
        // Named first: a route is found again by its name, and the run's is
        // usually "Course matinale", which says nothing about where it goes.
        onPress: () => setRouteDraft(run.name ?? autoRouteName(run.startedAt)),
      }]
      : []),
    ...(points.length > 1
      ? [{
        key: "edit", label: s.editRun[sport], icon: "cut-outline" as const,
        onPress: () => router.push({ pathname: "/run/edit/[id]", params: { id: String(run.id) } }),
      }]
      : []),
    ...(hasHealth && !run.healthUuid && !syncing
      ? [{ key: "health", label: s.addToHealth(healthStoreName()), icon: "heart-outline" as const, onPress: () => void sendToHealth() }]
      : []),
    ...(points.length > 0 && !exporting
      ? [{ key: "gpx", label: s.exportGpx, icon: "document-outline" as const, onPress: () => void exportGpx() }]
      : []),
    { key: "delete", label: s.delete, icon: "trash-outline", destructive: true, onPress: askDelete },
  ];

  async function keepAsRoute(typed: string) {
    const name = typed.trim() || autoRouteName(run.startedAt);
    setRouteDraft(null);
    try {
      const place = await placeName(points[0].lat, points[0].lng).catch(() => null);
      const routeId = await saveRunAsRoute(run.id, name, routeFromLine(runLine(points)), { place, preview: null });
      setData({ ...data!, run: { ...run, routeId } });
      Alert.alert(s.routeSaved, s.routeSavedMessage(name), [
        { text: s.ok, style: "cancel" },
        { text: s.openRoute, onPress: () => router.push({ pathname: "/route/[id]", params: { id: String(routeId) } }) },
      ]);
    } catch {
      Alert.alert(s.routeFailed, s.routeFailedMessage);
    }
  }

  async function exportGpx() {
    if (exporting) return;
    setExporting(true);
    try {
      const file = new File(Paths.cache, gpxFileName(run));
      file.create({ overwrite: true });
      file.writeSync(toGpx(run, points));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: "application/gpx+xml", UTI: "com.topografix.gpx" });
      } else {
        Alert.alert(s.shareUnavailable, s.shareUnavailableBody);
      }
    } catch (cause) {
      Alert.alert(s.exportFailed, cause instanceof Error ? cause.message : s.unexpectedError);
    } finally {
      setExporting(false);
    }
  }

  /**
   * Sends this one run to Health by hand. The automatic copy only covers runs
   * finished since the setting was turned on, so everything recorded before
   * that, and anything the copy missed, needs a way in.
   */
  async function sendToHealth() {
    if (syncing) return;
    setSyncing(true);
    try {
      const asked = await requestHealthAccess();
      const uuid = asked ? await syncRunToHealth(run.id) : null;
      if (!uuid) {
        // Only one of these two is a permission problem, and telling someone
        // to go change a setting that is already right is its own small
        // betrayal.
        Alert.alert(
          s.healthNothing(healthStoreName()),
          sharingRefused() ? s.healthRefused : s.healthFailed,
        );
        return;
      }
      setData({ run: { ...run, healthUuid: uuid }, points });
    } finally {
      setSyncing(false);
    }
  }

  /**
   * Draws the map for the share picture as soon as this screen has one to
   * draw, long before anyone asks to share.
   *
   * The wait is unavoidable — a map asked for its picture fetches and redraws
   * its own copy rather than reusing what is on screen, which takes a second
   * or two — but it need not be spent in front of the user. Spent here, while
   * they read their splits, it is spent for nothing they notice, and the
   * share sheet opens already finished.
   */
  function prepareCard() {
    if (cardMap || sharedPoints.length === 0) return;
    void cardMapSource.current
      ?.render()
      .then(setCardMap)
      .catch(() => {
        /* the sheet will draw its own when opened */
      });
  }

  async function saveName() {
    const next = draftName.trim();
    setRenaming(false);
    if (!next || next === run.name) return;
    try {
      await renameRun(run.id, next);
      setData({ run: { ...run, name: next }, points });
    } catch {
      Alert.alert(s.renameFailedTitle, s.renameFailed);
    }
  }

  // Dealt from the whole history with this page's copy of the run in it, so
  // a tag or a feel changed here changes the card at once.
  const card = history === null
    ? null
    : cardsOf([...history.filter((other) => other.id !== run.id), { ...run, weather }]).get(run.id) ?? null;

  async function shareCard() {
    const shot = viewShot();
    if (!shot || !runCard.current || sharingCard) return;
    setSharingCard(true);
    try {
      const uri = await shot.captureRef(runCard.current, { format: "png", quality: 1, result: "tmpfile" });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png" });
      } else {
        Alert.alert(s.shareUnavailable, s.shareUnavailableBody);
      }
    } catch (cause) {
      Alert.alert(s.cardImageFailed, cause instanceof Error ? cause.message : s.unexpectedError);
    } finally {
      setSharingCard(false);
    }
  }

  /**
   * The warning before deleting, in the system's own alert.
   *
   * The same one abandoning a programme uses, and for the same reason: an
   * irreversible choice should look like every other irreversible choice on
   * the phone rather than like a part of this app. A dialog we drew
   * ourselves is a dialog people read as furniture.
   */
  function askDelete() {
    Alert.alert(
      s.deleteTitle[sport],
      s.deleteBody + (planLinked ? s.deletePlanNote : ""),
      [
        { text: s.cancel, style: "cancel" },
        { text: s.delete, style: "destructive", onPress: removeRun },
      ],
    );
  }

  function removeRun() {
    // The copy in Health goes first: deleting the run here would otherwise
    // strand a workout that nothing in the app can reach any more.
    void forgetRunInHealth(run)
      .catch(() => undefined)
      .then(() => deleteRun(run.id))
      // Just finished, going back would land on the empty run screen: the
      // way out is the one "Done" takes.
      .then(() => (from !== undefined ? validate() : router.back()))
      .catch(() => Alert.alert(s.deleteFailedTitle, s.deleteFailed));
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Just finished, the page is closed with "Done", in the corner where
          back usually is: back would return to the empty run screen, the one
          place nobody wants to be once they have stopped. */}
      {/* No title in the bar: the run's own name stands just under it, larger. */}
      <Stack.Screen
        options={from !== undefined
          ? {
            title: "",
            headerBackVisible: false,
            gestureEnabled: false,
            headerRight: () => (
              <Pressable onPress={validate} accessibilityRole="button" hitSlop={10}>
                <Text style={styles.headerDone}>{s.validate}</Text>
              </Pressable>
            ),
          }
          : { title: "" }}
      />

      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Pressable
            onPress={() => {
              setDraftName(run.name ?? "");
              setRenaming(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={s.renameLabel[sport]}
            hitSlop={8}
            style={styles.nameRow}
          >
            <Text style={styles.name} numberOfLines={1}>{run.name ?? s.untitled}</Text>
            <Ionicons name="pencil" size={15} color={colors.subtle} />
          </Pressable>
          <Text style={styles.date}>{formatDate(run.startedAt)}</Text>
          {onRoute ? (
            <Text style={styles.onRoute} numberOfLines={1}>
              {onRoute.name}
              {" · "}
              {onRoute.record.best.id === run.id
                ? onRoute.record.runs > 1 ? s.routeRecord : s.routeFirst
                : s.routeBehind(formatDuration(run.durationS - onRoute.record.best.durationS))}
            </Text>
          ) : null}
        </View>
        {/* Absent rather than broken where the screenshot module is: a button
            that always fails is worse than one that was never offered. */}
        {canShareImage() ? (
        <Pressable
          onPress={() => setSharingImage(true)}
          disabled={sharedPoints.length === 0}
          accessibilityRole="button"
          accessibilityLabel={s.shareImageLabel[sport]}
          hitSlop={10}
          style={({ pressed }) => [
            styles.share,
            sharedPoints.length === 0 && styles.shareOff,
            pressed && styles.sharePressed,
          ]}
        >
          <Ionicons name="share-outline" size={19} color={colors.text} />
        </Pressable>
        ) : null}
        <DropdownMenu items={actions} accessibilityLabel={s.actions[sport]} />
      </View>

      {/* Straight off a run, its card waits face down at the top of the page:
          the one thing here that was not there before the run. */}
      {from !== undefined && card ? (
        <PressableScale
          onPress={() => router.push(cardHref([{ kind: "run", runId: run.id }], { seenThrough: run.id }))}
          accessibilityRole="button"
          style={styles.cardPrompt}
        >
          <View style={styles.cardPromptText}>
            <Text style={styles.cardPromptLabel}>
              {cardsSeenThrough !== null && cardsSeenThrough >= run.id ? s.cardSeen : s.cardWaiting}
            </Text>
            <Text style={styles.cardPromptTitle}>
              {cardsSeenThrough !== null && cardsSeenThrough >= run.id ? s.cardAgain : s.cardTurn}
            </Text>
          </View>
          <View style={styles.cardPromptBack}>
            <CardBack small />
          </View>
        </PressableScale>
      ) : null}

      <View style={styles.section}>
        <Metric label={s.distance} value={formatDistance(run.distanceM)} unit={distanceUnit()} large />
        <View style={styles.row}>
          <Metric label={s.duration} value={formatDuration(run.durationS)} />
          {riding ? (
            <Metric label={s.avgSpeed} value={formatSpeed(avgSpeedMs)} unit={speedUnit()} />
          ) : (
            <Metric label={s.avgPace} value={formatPace(run.avgPaceSKm)} unit={paceUnit()} />
          )}
        </View>
        {pauses.length > 0 ? (
          <View style={styles.row}>
            <Metric label={s.totalTime} value={formatDuration(run.durationS + stoppedS)} />
            {riding ? (
              <Metric label={s.realSpeed} value={formatSpeed(run.distanceM / (run.durationS + stoppedS))} unit={speedUnit()} />
            ) : (
              <Metric label={s.realPace} value={formatPace((run.durationS + stoppedS) / (run.distanceM / 1000))} unit={paceUnit()} />
            )}
          </View>
        ) : null}
        {run.elevationGainM !== null && (
          <View style={styles.row}>
            <Metric label={s.elevationGain} value={formatElevation(run.elevationGainM)} unit={elevationUnit()} />
            {riding ? (
              topSpeed !== null ? <Metric label={s.topSpeed} value={formatSpeed(topSpeed)} unit={speedUnit()} /> : null
            ) : fastestPaceSKm !== null ? (
              <Metric label={s.bestSplit(distanceUnit())} value={formatPace(fastestPaceSKm)} unit={paceUnit()} />
            ) : null}
          </View>
        )}
      </View>

      {/* The map straight under the headline figures: where the run went
          is the first thing anyone looks for after how far and how fast. */}
      {/* A run typed in by hand has no track to draw. */}
      {points.length > 1 ? (
        <RunMap
          points={points}
          fitAll
          replayable
          onToggleFullscreen={() => setMapExpanded(true)}
          style={styles.map}
        />
      ) : null}

      {hasMoreFigures ? (
      <View style={styles.section}>
        {descentM !== null && effort !== null ? (
          <View style={styles.row}>
            <Metric label={s.elevationLoss} value={formatElevation(descentM)} unit={elevationUnit()} />
            {/* Kilometres on purpose: effort km are a rating, like a race's name. */}
            <Metric label={s.effortKm} value={decimal(effort.toFixed(1))} unit="km" />
          </View>
        ) : null}
        {energyKcal !== null ? (
          <View style={styles.row}>
            <Metric label={s.estimatedCalories} value={formatEnergy(energyKcal)} unit="kcal" />
          </View>
        ) : null}
        {run.cadenceSpm !== null || showGradePace ? (
          <View style={styles.row}>
            {showGradePace ? (
              <Metric label={s.gradePace} value={formatPace(gradePace)} unit={paceUnit()} />
            ) : null}
            {run.cadenceSpm !== null ? (
              <Metric label={s.cadence} value={String(run.cadenceSpm)} unit={s.stepsPerMin} />
            ) : null}
          </View>
        ) : null}
        {/* Among the measurements rather than off in a section of its own:
            the weather is a fact about this run, the same as its dénivelé,
            and it explains an allure that the other figures alone cannot.
            Absent on runs recorded before the app knew how to ask, and on
            runs imported from a file — so nothing here is ever a placeholder
            waiting to be filled. */}
        {weather && (
          <>
            <View style={styles.row}>
              <Metric
                label={s.weather}
                value={formatTemperature(weather.temperatureC)}
                unit={
                  Math.round(weather.feelsLikeC) !== Math.round(weather.temperatureC)
                    ? s.feelsLike(formatTemperature(weather.feelsLikeC))
                    : undefined
                }
              />
              <Metric label={s.wind} value={formatWind(weather.windKmh)} unit={speedUnit()} />
            </View>
            {/* The sky in words, and the rain only when there was some.
                Absent altogether when the model gave no code: an icon beside
                an empty line reads as something that failed to load. */}
            {sky ? (
              <View style={styles.sky}>
                <Ionicons
                  name={weatherIcon(weather.code, weather.day)}
                  size={16}
                  color={colors.muted}
                />
                <Text style={styles.skyText}>{sky}</Text>
              </View>
            ) : null}
          </>
        )}
        {run.heart && (
          <View style={styles.row}>
            <Metric label={s.avgHeartRate} value={formatBpm(run.heart.avgBpm)} unit="bpm" />
            <Metric label={s.maxHeartRate} value={formatBpm(run.heart.maxBpm)} unit="bpm" />
          </View>
        )}
      </View>
      ) : null}

      {/* Its own section rather than another pair of figures: five bars are a
          shape of an effort, and the shape is the point. A steady endurance
          run and a session of intervals can share an average to the beat and
          look nothing alike here. */}
      {run.heart && run.heart.maxHeartRate !== null && run.heart.zonesS.some((seconds) => seconds > 0) ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.heartZones}</Text>
          <Zones heart={run.heart} />
          <Text style={styles.zoneNote}>
            {s.zoneNote(run.heart.maxHeartRate)}
          </Text>
        </View>
      ) : null}

      {sharedPoints.length > 0 && (
        <CardMapSource ref={cardMapSource} points={sharedPoints} onReady={prepareCard} />
      )}

      <Modal visible={mapExpanded} animationType="slide" onRequestClose={() => setMapExpanded(false)}>
        <View style={styles.fullMap}>
          <RunMap
            points={points}
            fitAll
            fullscreen
            replayable
            onToggleFullscreen={() => setMapExpanded(false)}
            style={styles.fullMapInner}
          />
        </View>
      </Modal>

      {/* The one thing in this screen the phone could not have measured, and
          the only way a programme ever learns it asked too much. Offered on
          every run, not only planned ones: what a run cost you is true of the
          run, whoever asked for it. A ride is not asked: its effort feeds
          no programme. */}
      {riding ? null : (
      <View style={styles.section}>
        <View style={styles.feelHead}>
          <Text style={styles.sectionTitle}>{s.feel}</Text>
          {/* Settled once the run has been closed, and reopened on request.
              An answer given at the end of a run is the honest one; the same
              answer revisited a fortnight later, next to the splits and the
              records, is a memory arguing with itself. Locked rather than
              frozen, because a mistaken tap deserves a way back and the app
              has no business deciding you were wrong about your own legs. */}
          {from === undefined && run.exertion !== null ? (
            <Pressable
              onPress={() => setEditingFeel((on) => !on)}
              accessibilityRole="button"
              hitSlop={10}
              style={({ pressed }) => [pressed && styles.sharePressed]}
            >
              {/* A toggle, not a one-way door. Opening the answer without
                  offering a way to close it again left the only exit through
                  the back button, which reads as the app having got stuck.
                  Each tap is already saved, so this settles rather than
                  commits. */}
              <Text style={styles.feelEdit}>{editingFeel ? s.done : s.edit}</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.feelRow}>
          {([1, 2, 3, 4, 5] as const).map((level) => {
            const on = run.exertion === level;
            return (
              <Pressable
                key={level}
                disabled={!canEditFeel}
                onPress={() => {
                  // Tapping the answer already given takes it back, so a
                  // mistaken tap is not permanent.
                  const next: Exertion | null = on ? null : level;
                  setData({ run: { ...run, exertion: next }, points });
                  void setRunExertion(run.id, next).catch(() => undefined);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={exertionName(level)}
                style={({ pressed }) => [
                  styles.feel,
                  on && styles.feelOn,
                  !canEditFeel && !on && styles.feelLocked,
                  pressed && styles.sharePressed,
                ]}
              >
                <Text style={[styles.feelLabel, on && styles.feelLabelOn]}>{level}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.feelName}>
          {run.exertion === null
            ? s.feelPrompt
            : exertionName(run.exertion)}
        </Text>
      </View>
      )}

      {/* Right under the exertion, because both answer the same question in
          different words: what this run was, beyond the numbers the phone
          collected by itself. */}
      <PlanAttachment
        runId={run.id}
        durationS={run.durationS}
        // The delete warning has to know too: detaching here changes what
        // deleting the run would give back.
        onChange={() => {
          void planSessionOfRun(run.id)
            .then((linked) => setPlanLinked(linked !== null))
            .catch(() => undefined);
        }}
      />

      {profile.length > 1 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.profile}</Text>
          {/* The same chart as the pace and the heart rate below it, against
              the same distance, so a slow stretch can be read straight down
              from the climb that caused it. The scale runs from the run's
              own lowest point, not from sea level: a hundred metres of
              climbing matters, the altitude it happened at does not. */}
          <LineChart
            points={profile.map((point) => ({ distanceM: point.distanceM, value: point.altitudeM }))}
            format={formatElevation}
            unit={elevationUnit()}
          />
        </View>
      )}

      {riding ? (
        speedLine.length > 1 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{s.speedChart}</Text>
            <LineChart points={speedLine} format={formatSpeed} unit={speedUnit()} />
          </View>
        )
      ) : paceLine.length > 1 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.paceChart}</Text>
          <LineChart points={paceLine} format={formatPace} invert unit={paceUnit()} />
        </View>
      )}

      {heartLine.length > 1 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.heartChart}</Text>
          <LineChart points={heartLine} format={(bpm) => String(Math.round(bpm))} unit="bpm" />
        </View>
      )}

      {/* The run's section of the page: what the runner says about it. */}
      <RunDetails run={run} onChange={(patch) => setData({ ...data, run: { ...run, ...patch } })} />

      {/* What the run leaves in the collection. Under the details, since the
          tags and the feel said there are part of what deals it. */}
      {card ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.card}</Text>
          {/* Every card leans with the phone; the rarer ones also catch the light. */}
          <TiltCard enabled>
            <RunCard ref={runCard} card={card} run={run} privacyRadiusM={privacyRadiusM} />
          </TiltCard>
          {viewShot() ? (
            <Button
              label={s.shareCard}
              variant="secondary"
              disabled={sharingCard}
              onPress={() => void shareCard()}
            />
          ) : null}
        </View>
      ) : null}

      {run.blocks.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {plannedSession ? sessionName(plannedSession) : s.session}
          </Text>
          {/* Each block beside what it asked for. A repetition is only worth
              reading next to its target: four hundred metres in 1:32 means
              nothing until you know four hundred were the point. */}
          {run.blocks.map((block, index) => (
            <BlockRow key={index} block={block} rank={index + 1} />
          ))}
          {/* What the test was for, said once it has been run through. */}
          {vma !== null ? (
            <View style={styles.vma}>
              <View style={styles.vmaText}>
                <Text style={styles.vmaLabel}>{s.vma}</Text>
                <Text style={styles.vmaDetail}>{s.vmaDetail}</Text>
              </View>
              <Text style={styles.vmaValue}>
                {formatSpeed(vma)}
                <Text style={styles.vmaUnit}> {speedUnit()}</Text>
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {laps.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.laps}</Text>
          {laps.map((lap) => (
            <LapRow key={lap.number} lap={lap} fastest={lap.number === fastestLap} words={s} />
          ))}
        </View>
      )}

      {pauses.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {`${s.paused(pauses.length)} · ${formatDuration(Math.round(stoppedS))}`}
          </Text>
          {pauses.map((pause, index) => (
            <View key={pause.afterS} style={styles.block}>
              <Text style={styles.blockRank}>{index + 1}</Text>
              <View style={styles.blockText}>
                <Text style={styles.blockName}>{s.pauseAt(`${formatDistance(pause.atM)} ${distanceUnit()}`)}</Text>
                <Text style={styles.blockDone}>{s.pauseAfter(formatDuration(Math.round(pause.afterS)))}</Text>
              </View>
              <Text style={styles.blockPace}>{formatDuration(Math.round(pause.durationS))}</Text>
            </View>
          ))}
        </View>
      )}

      {runEfforts.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.bestEfforts}</Text>
          {runEfforts.map(([key, seconds]) => (
            <View key={key} style={styles.effort}>
              <Text style={styles.effortName}>{distanceName(key)}</Text>
              {recordHolders[key] === run.id ? (
                <View style={styles.recordChip}>
                  <Text style={styles.recordChipText}>{s.record}</Text>
                </View>
              ) : null}
              <Text style={styles.effortTime}>{formatDuration(Math.round(seconds))}</Text>
            </View>
          ))}
        </View>
      )}

      {kilometres.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{s.splits}</Text>
          {kilometres.map((split) => {
            const pace = split.durationS / (split.distanceM / 1000);
            const isBest = !split.partial && fastest !== null && split.durationS === fastest && fullCount > 1;
            return (
              <View key={split.km} style={styles.split}>
                <Text style={styles.splitKm}>
                  {split.partial ? `${formatDistance(split.distanceM)} ${distanceUnit()}` : `${distanceUnit()} ${split.km}`}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      { width: `${Math.min(100, ((fastestPaceSKm ?? pace) / pace) * 100)}%` },
                      isBest && styles.barBest,
                    ]}
                  />
                </View>
                <Text style={[styles.splitPace, riding && styles.splitSpeed, isBest && styles.best]}>
                  {riding ? `${formatSpeed(1000 / pace)} ${speedUnit()}` : formatPace(pace)}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.footnotes}>
        {points.length === 0 ? <Text style={styles.muted}>{s.manual}</Text> : null}
        {hasHealth && run.healthUuid && (
          <View style={styles.synced}>
            <Ionicons name="heart" size={12} color={colors.accent} />
            <Text style={styles.syncedText}>{run.source ? s.importedFrom(healthStoreName(), run.source) : s.copiedToHealth(healthStoreName())}</Text>
          </View>
        )}
      </View>

      {/* Only for a run just finished. Opened from the history or the plan,
          the sheet is something you leave by going back, and a button
          claiming to validate what is already recorded would be noise. */}
      {from ? (
        <View style={styles.validate}>
          {/* Never greyed out: the feeling is asked for in its own sheet the
              moment the run ends, and somebody who put it off has chosen to. */}
          <Button label={s.validate} onPress={validate} />
        </View>
      ) : null}

      <FeelSheet
        // Only for a run just finished and not yet rated. Derived rather than
        // stored, so answering closes it by itself.
        visible={!riding && from !== undefined && !feelLater && run.exertion === null}
        onChoose={(level) => {
          setData({ run: { ...run, exertion: level }, points });
          void setRunExertion(run.id, level).catch(() => undefined);
        }}
        onLater={() => setFeelLater(true)}
      />

      <ShareRunSheet
        visible={sharingImage}
        // The run as it now stands rather than as it was read off disk: a
        // reading that arrived after the screen opened belongs on the picture
        // too, and the card is drawn from whatever it is handed.
        run={weather === run.weather ? run : { ...run, weather }}
        points={sharedPoints}
        preparedMapUri={cardMap}
        onClose={() => setSharingImage(false)}
      />


      <Modal visible={renaming} transparent animationType="fade" onRequestClose={() => setRenaming(false)}>
        <Pressable style={styles.backdrop} onPress={() => setRenaming(false)}>
          {/* Stops a tap inside the card from closing it. */}
          <Pressable style={styles.dialog} onPress={() => undefined}>
            <Text style={styles.dialogTitle}>{s.runName[sport]}</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder={autoName(run.startedAt, riding)}
              placeholderTextColor={colors.subtle}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => void saveName()}
              style={styles.input}
            />
            <View style={styles.dialogActions}>
              <Button label={s.cancel} variant="secondary" onPress={() => setRenaming(false)} />
              <Button label={s.save} onPress={() => void saveName()} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={routeDraft !== null} transparent animationType="fade" onRequestClose={() => setRouteDraft(null)}>
        <Pressable style={styles.backdrop} onPress={() => setRouteDraft(null)}>
          {/* Stops a tap inside the card from closing it. */}
          <Pressable style={styles.dialog} onPress={() => undefined}>
            <Text style={styles.dialogTitle}>{s.routeName}</Text>
            <Text style={styles.dialogHint}>{s.routeNameHint}</Text>
            <TextInput
              value={routeDraft ?? ""}
              onChangeText={setRouteDraft}
              placeholder={autoRouteName(run.startedAt)}
              placeholderTextColor={colors.subtle}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={() => void keepAsRoute(routeDraft ?? "")}
              maxLength={60}
              style={styles.input}
            />
            <View style={styles.dialogActions}>
              <Button label={s.cancel} variant="secondary" onPress={() => setRouteDraft(null)} />
              <Button label={s.save} onPress={() => void keepAsRoute(routeDraft ?? "")} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const GUTTER = 20;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 40 },
  centered: {
    flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background,
  },

  cardPrompt: {
    flexDirection: "row", alignItems: "center", gap: 14, overflow: "hidden",
    marginHorizontal: 12, marginTop: 4, marginBottom: 8, borderRadius: 20,
    backgroundColor: colors.stage, paddingVertical: 14, paddingLeft: 16, paddingRight: 16,
  },
  cardPromptText: { flex: 1, gap: 2 },
  cardPromptLabel: {
    color: colors.onStage, opacity: 0.75, fontSize: 10.5, fontFamily: font.semibold,
    letterSpacing: 1.3, textTransform: "uppercase",
  },
  cardPromptTitle: { color: colors.onStage, fontSize: 15.5, fontFamily: font.bold, letterSpacing: -0.3 },
  // A card back in miniature, its frame against the stage.
  cardPromptBack: {
    width: 46, height: 64, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: colors.glassRule,
    transform: [{ rotate: "-6deg" }],
  },
  heading: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8,
    paddingHorizontal: GUTTER, paddingTop: 4, paddingBottom: 13,
  },
  headingText: { flex: 1, gap: 3 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  // Same ring as the history's export button, so the two read as the same
  // kind of control rather than as two unrelated icons.
  share: {
    width: 40, height: 40, borderRadius: 20, flexShrink: 0,
    alignItems: "center", justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline,
  },
  shareOff: { opacity: 0.35 },
  sharePressed: { backgroundColor: colors.sunken },
  name: { color: colors.text, fontSize: 20, fontFamily: font.bold, letterSpacing: -0.4 },
  date: { color: colors.subtle, fontSize: 13.5, fontFamily: font.regular },
  onRoute: { color: colors.accent, fontSize: 13, fontFamily: font.semibold },

  // Set apart from the export and delete pair below it: closing a run and
  // disposing of one are not the same kind of act, and a button stacked
  // against those two reads as a third member of the group.
  headerDone: { color: colors.accent, fontSize: 15.5, fontFamily: font.semibold },
  validate: {
    paddingHorizontal: GUTTER, paddingTop: 20, paddingBottom: 22, gap: 7,
    marginBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline,
  },
  feelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  feelEdit: { color: colors.accent, fontSize: 11.5, fontFamily: font.semibold },
  feelRow: { flexDirection: "row", gap: 8, paddingTop: 2 },
  feelLocked: { borderColor: "transparent", opacity: 0.45 },
  feel: {
    flex: 1, aspectRatio: 1.6, alignItems: "center", justifyContent: "center", borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline,
  },
  feelOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  feelLabel: { color: colors.muted, fontSize: 14, fontFamily: font.semibold },
  feelLabelOn: { color: colors.accentText },
  feelName: { color: colors.subtle, fontSize: 11, fontFamily: font.regular, paddingTop: 6 },


  section: {
    paddingHorizontal: GUTTER, paddingVertical: 15, gap: 11,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline,
  },
  sectionTitle: {
    color: colors.subtle, fontSize: 10.5, fontFamily: font.semibold,
    letterSpacing: 1.3, textTransform: "uppercase",
  },
  row: { flexDirection: "row", gap: 16 },
  zones: { gap: 7 },
  zoneRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  // Stated rather than shared: the five names have to line their bars up with
  // one another, and a column that sizes itself to its text would step in and
  // out down the list.
  zoneName: { width: 108, color: colors.muted, fontSize: 12.5, fontFamily: font.medium },
  zoneTrack: { flex: 1, height: 7, borderRadius: 3.5, backgroundColor: colors.sunken },
  zoneFill: { height: 7, borderRadius: 3.5, backgroundColor: colors.accent },
  zoneTime: {
    width: 52, textAlign: "right", color: colors.text, fontSize: 12.5,
    fontFamily: font.semibold, fontVariant: ["tabular-nums"],
  },
  zoneNote: { color: colors.subtle, fontSize: 11.5, fontFamily: font.regular, lineHeight: 17 },

  sky: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: -2 },
  skyText: { color: colors.muted, fontFamily: font.medium, fontSize: 14 },

  map: { height: 260, borderRadius: 0, marginTop: 4 },
  fullMap: { flex: 1, backgroundColor: colors.background },
  fullMapInner: { flex: 1, borderRadius: 0 },

  block: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 5 },
  // The number anchors the row: mid-list, a repetition is found by its rank
  // before it is found by its name.
  blockRank: {
    color: colors.subtle, width: 19, fontSize: 11,
    fontFamily: font.semibold, fontVariant: ["tabular-nums"],
  },
  blockText: { flex: 1, gap: 1 },
  blockName: { color: colors.text, fontSize: 12.5, fontFamily: font.semibold },
  blockDone: { color: colors.muted, fontSize: 12, fontFamily: font.regular, fontVariant: ["tabular-nums"] },
  vma: {
    flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10,
    padding: 14, borderRadius: 14, backgroundColor: colors.accentSoft,
  },
  vmaText: { flex: 1, gap: 2 },
  vmaLabel: { color: colors.accent, fontSize: 15, fontFamily: font.semibold },
  vmaDetail: { color: colors.muted, fontSize: 12, fontFamily: font.regular },
  vmaValue: { color: colors.accent, fontSize: 19, fontFamily: font.bold, fontVariant: ["tabular-nums"] },
  vmaUnit: { fontSize: 13.5, fontFamily: font.semibold },
  blockPace: {
    color: colors.text, fontSize: 12.5, fontFamily: font.semibold,
    fontVariant: ["tabular-nums"],
  },
  // Only the efforts are tinted. Warm-ups and recoveries are there to be run,
  // not to be read.
  blockEffort: { color: colors.accent },

  split: { flexDirection: "row", alignItems: "center", gap: 12 },
  effort: { flexDirection: "row", alignItems: "center", gap: 10 },
  effortName: { flex: 1, color: colors.text, fontSize: 14.5, fontFamily: font.medium },
  effortTime: {
    color: colors.text, fontSize: 15.5, fontFamily: font.semibold, fontVariant: ["tabular-nums"],
  },
  recordChip: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.accentSoft,
  },
  recordChipText: { color: colors.accent, fontSize: 11, fontFamily: font.semibold },
  splitKm: { color: colors.muted, width: 52, fontFamily: font.regular, fontSize: 12.5, fontVariant: ["tabular-nums"] },
  barTrack: { flex: 1, height: 6, backgroundColor: colors.sunken, overflow: "hidden" },
  bar: { height: "100%", backgroundColor: colors.accentSoft },
  barBest: { backgroundColor: colors.accent },
  splitPace: {
    color: colors.text, width: 52, textAlign: "right",
    fontSize: 14, fontFamily: font.semibold, fontVariant: ["tabular-nums"],
  },
  // "27,4 km/h" is wider than "4:35".
  splitSpeed: { width: 84 },
  best: { color: colors.accent },

  footnotes: { alignItems: "center", gap: 4, paddingVertical: 13 },
  muted: { color: colors.subtle, fontFamily: font.regular, fontSize: 12, textAlign: "center" },
  synced: { flexDirection: "row", alignItems: "center", gap: 5 },
  syncedText: { color: colors.accent, fontSize: 12, fontFamily: font.medium },

  backdrop: {
    flex: 1, backgroundColor: colors.scrim,
    alignItems: "center", justifyContent: "center", padding: 28,
  },
  dialog: {
    width: "100%", backgroundColor: colors.background, borderRadius: 10, padding: 20, gap: 14,
    ...floatingShadow,
  },
  dialogTitle: { color: colors.text, fontSize: 14, fontFamily: font.bold },
  dialogHint: { color: colors.muted, fontSize: 13, fontFamily: font.regular, lineHeight: 17, marginTop: -4 },
  input: {
    backgroundColor: colors.background, borderRadius: 6, paddingHorizontal: 13, paddingVertical: 11,
    fontFamily: font.regular, fontSize: 15.5, color: colors.text, borderWidth: 1, borderColor: colors.hairline,
  },
  dialogActions: { flexDirection: "row", gap: 10 },
});
