import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter, useScrollToTop } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Alert, FlatList, Image, Pressable, StyleSheet, Text, TextInput, useColorScheme, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Polyline } from "react-native-svg";
import { Chip, ChipRow } from "@/components/Chip";
import { ChoiceSheet } from "@/components/ChoiceSheet";
import { EmptyState } from "@/components/EmptyState";
import { HeaderButton } from "@/components/HeaderButton";
import { NoMatch } from "@/components/NoMatch";
import { RunButtonText } from "@/components/RunButtonText";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { RouteSnapshot, type RouteSnapshotHandle } from "@/components/RouteSnapshot";
import { deleteRoute, listRoutes, routeRecords, setRoutePreview, type RouteRecord } from "@/lib/db";
import { deleteArea } from "@/lib/offlineMap";
import { importRaceCourse, importRouteFiles } from "@/lib/files";
import { updateRacePlan, upcomingRaces, type UpcomingRace } from "@/lib/racePlan";
import { RecordRow } from "@/components/RecordRow";
import { SectionHeader } from "@/components/SectionHeader";
import { daysUntil } from "@tread/core/raceDay";
import { formatDistance, formatDuration } from "@tread/core/format";
import { defineStrings, intlLocale, plural, useStrings } from "@tread/core/i18n";
import { useTabBarSpace } from "@/lib/layout";
import { useKnownLocation } from "@/lib/location";
import {
  filterName, findRoutes, ROUTE_FILTERS, ROUTE_SORTS, sortName, type RouteFilter, type RouteSort,
} from "@tread/core/routeFilter";
import { drawnLine, isLoop, thumbnail, type StoredRoute } from "@tread/core/route";
import { setRoute, useSettings } from "@/lib/settings";
import { colors, font, literalColors } from "@/lib/theme";
import { distanceUnit } from "@tread/core/units";

const routesStrings = defineStrings({
  fr: {
    title: "Parcours",
    importDone: "Import terminé",
    importFailed: "Import impossible",
    unexpectedError: "Erreur inattendue.",
    deleteTitle: "Supprimer ce parcours ?",
    deleteBody: (name: string, km: string) => `${name}, ${km} ${distanceUnit()}. Tes courses ne sont pas touchées.`,
    cancel: "Annuler",
    delete: "Supprimer",
    hintNone: "Touche pour modifier, ▶ pour partir courir dessus",
    hintChosen: "Celui marqué « sur ta carte » s'affiche pendant tes courses",
    drawNew: "Dessiner un nouveau parcours",
    newShort: "Nouveau",
    draw: "Dessiner un parcours",
    drawDetail: "Touche la carte, le tracé suit les rues.",
    importGpxDetail: "Depuis un planificateur, une montre ou un ami.",
    importing: "Import…",
    importGpx: "Importer un fichier GPX",
    edit: (name: string) => `${name}, modifier`,
    loop: "boucle",
    oneWay: "aller",
    onMap: " · sur ta carte",
    recordTime: (time: string) => ` · record ${time}`,
    run: (name: string) => `Courir ${name}`,
    search: "Rechercher un parcours ou un lieu",
    clearSearch: "Effacer la recherche",
    sort: "Trier",
    sortBy: (name: string) => `Trier : ${name}`,
    noMatch: "Aucun parcours ne correspond.",
    count: (shown: number, total: number) => `${shown} sur ${total}`,
    raceShort: "Course",
    addRace: "Ajouter une course officielle",
    addRaceTitle: "Ajouter une course",
    raceFromGpx: "Importer le GPX du parcours",
    raceFromGpxDetail: "Souvent sur le site de l'organisateur.",
    raceFromRoute: (name: string) => name,
    raceFromRouteDetail: "Un de tes parcours",
    upcoming: "Courses à venir",
    raceToday: "Aujourd'hui",
    raceIn: (days: number) => `J-${days}`,
    raceDetail: (when: string, distance: string) => `${when} · ${distance}`,
    removeRaceTitle: "Retirer de tes courses à venir ?",
    removeRaceBody: (name: string) => `${name} : la date est retirée, le parcours et ton objectif restent.`,
    removeRace: "Retirer",
    planRace: "Préparer une course",
    planRaceDetail: "Le parcours officiel, la date et ton objectif.",
  },
  en: {
    title: "Routes",
    importDone: "Import complete",
    importFailed: "Import failed",
    unexpectedError: "Unexpected error.",
    deleteTitle: "Delete this route?",
    deleteBody: (name: string, km: string) => `${name}, ${km} ${distanceUnit()}. Your runs are not affected.`,
    cancel: "Cancel",
    delete: "Delete",
    hintNone: "Tap to edit, ▶ to go run it",
    hintChosen: "The one marked “on your map” shows during your runs",
    drawNew: "Draw a new route",
    newShort: "New",
    draw: "Draw a route",
    drawDetail: "Tap the map and the line follows the streets.",
    importGpxDetail: "From a route planner, a watch or a friend.",
    importing: "Importing…",
    importGpx: "Import a GPX file",
    edit: (name: string) => `${name}, edit`,
    loop: "loop",
    oneWay: "one way",
    onMap: " · on your map",
    recordTime: (time: string) => ` · best ${time}`,
    run: (name: string) => `Run ${name}`,
    search: "Search a route or a place",
    clearSearch: "Clear the search",
    sort: "Sort",
    sortBy: (name: string) => `Sort: ${name}`,
    noMatch: "No route matches.",
    count: (shown: number, total: number) => `${shown} of ${total}`,
    raceShort: "Race",
    addRace: "Add an official race",
    addRaceTitle: "Add a race",
    raceFromGpx: "Import the course GPX",
    raceFromGpxDetail: "Often on the organiser's website.",
    raceFromRoute: (name: string) => name,
    raceFromRouteDetail: "One of your routes",
    upcoming: "Upcoming races",
    raceToday: "Today",
    raceIn: (days: number) => `${plural(days, "day", "days")} to go`,
    raceDetail: (when: string, distance: string) => `${when} · ${distance}`,
    removeRaceTitle: "Remove from your upcoming races?",
    removeRaceBody: (name: string) => `${name}: the date is removed; the course and your goal stay.`,
    removeRace: "Remove",
    planRace: "Plan a race",
    planRaceDetail: "The official course, the date and your goal.",
  },
});

/**
 * The shape of the picture kept of each route, and so of the row it sits in.
 *
 * The same ratio the snapshot is taken at, so nothing is cropped or
 * stretched between the two.
 */
const PREVIEW_RATIO = 800 / 340;

/** Side of the drawn shape, for routes with no picture. */
const SHAPE = 96;

/**
 * What a route looks like: its map if one was kept, its bare shape otherwise.
 *
 * The picture is taken once, when the route is drawn, and only routes drawn
 * before the app learned to do that have none. Those fall back to the shape
 * alone, which is recognisable anyway — nobody identifies their saturday loop
 * by the street names on it.
 */
function RouteLook({ route }: { route: StoredRoute }) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";

  if (route.preview) {
    return <Image source={{ uri: route.preview }} style={styles.preview} resizeMode="cover" />;
  }

  const shape = thumbnail(drawnLine(route), SHAPE);
  return (
    <View style={[styles.preview, styles.shapeOnly]}>
      {shape.length > 1 ? (
        <Svg width={SHAPE} height={SHAPE}>
          <Polyline
            points={shape.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ")}
            stroke={literalColors.track[scheme]}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * The routes drawn to be run.
 *
 * A tab rather than a button on the map, which is where this started. A route
 * outlives the run it was drawn for — it is used again next week, renamed,
 * thrown away — and none of that belongs behind a control that only exists
 * while you are standing on a start line.
 *
 * Choosing one here is the same act as choosing it there: the running screen
 * reads the same setting and draws whatever it names under your track.
 */
export default function RoutesScreen() {
  const s = useStrings(routesStrings);
  const list = useRef<FlatList<StoredRoute>>(null);
  useScrollToTop(list);
  const router = useRouter();
  const tabBarSpace = useTabBarSpace();
  const chosen = useSettings().routeId;
  const [routes, setRoutes] = useState<StoredRoute[] | null>(null);
  const [records, setRecords] = useState<Map<number, RouteRecord>>(new Map());
  const [importing, setImporting] = useState(false);
  const [races, setRaces] = useState<UpcomingRace[]>([]);
  const [addingRace, setAddingRace] = useState(false);
  // The moment the tab was last shown: the races' countdowns count from it.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<RouteFilter[]>([]);
  const [sort, setSort] = useState<RouteSort>("recent");
  const [choosingSort, setChoosingSort] = useState(false);
  const here = useKnownLocation();
  const camera = useRef<RouteSnapshotHandle>(null);
  /** Routes already photographed in this session, so none is done twice. */
  const shot = useRef(new Set<number>());

  /**
   * Photograph the routes that have no picture yet, one at a time.
   *
   * A route drawn in the editor is photographed there, by the map that is
   * already on screen with it. One that arrived from a file has never been on
   * any map — so the list takes it here, off screen, the first time it shows
   * it. Doing it for anything missing a picture rather than at the moment of
   * import also mends the routes drawn before the app took pictures at all.
   *
   * One at a time because they share one map, and quietly: a picture that
   * cannot be taken leaves the row drawing the bare shape, which is what it
   * was doing anyway.
   */
  const photograph = useCallback(async (found: StoredRoute[]) => {
    for (const route of found) {
      if (route.preview || shot.current.has(route.id) || route.waypoints.length < 2) continue;
      shot.current.add(route.id);

      const taken = await camera.current?.capture(route);
      if (!taken) continue;
      await setRoutePreview(route.id, taken).catch(() => undefined);
      setRoutes((current) => (current ?? []).map((item) =>
        (item.id === route.id ? { ...item, preview: taken } : item)));
    }
  }, []);

  const load = useCallback(() => {
    listRoutes()
      .then((found) => {
        setRoutes(found);
        void photograph(found);
      })
      .catch(() => setRoutes([]));
    // Each route's fastest run, shown under it once it has been run.
    routeRecords().then(setRecords).catch(() => undefined);
    upcomingRaces().then(setRaces).catch(() => setRaces([]));
  }, [photograph]);

  // Reloaded on every arrival: the last thing somebody did before coming back
  // here was probably draw the route they are about to pick.
  useFocusEffect(useCallback(() => {
    setOpenedAt(Date.now());
    load();
  }, [load]));

  /**
   * Routes from GPX files — a planner on a computer, a watch, a friend.
   * Offered on the empty list, and in Réglages › Données for later.
   */
  async function importGpx() {
    if (importing) return;
    setImporting(true);
    try {
      const summary = await importRouteFiles();
      if (summary === null) return;
      load();
      Alert.alert(routesStrings().importDone, summary);
    } catch (cause) {
      const text = routesStrings();
      Alert.alert(text.importFailed, cause instanceof Error ? cause.message : text.unexpectedError);
    } finally {
      setImporting(false);
    }
  }

  const draw = () => router.push({ pathname: "/route/[id]", params: { id: "new" } });

  /** A race is planned on a course: opened on its plan, the date asked first. */
  const planOn = (routeId: number) =>
    router.push({ pathname: "/race-plan/[id]", params: { id: String(routeId), pickDate: "1" } });

  /** Off the list of races: the date goes, the course and its plan stay. */
  function removeRace(race: UpcomingRace) {
    const text = routesStrings();
    Alert.alert(text.removeRaceTitle, text.removeRaceBody(race.route.name), [
      { text: text.cancel, style: "cancel" },
      {
        text: text.removeRace,
        style: "destructive",
        onPress: () => {
          setRaces((current) => current.filter((held) => held.route.id !== race.route.id));
          void updateRacePlan(race.route.id, { date: null }).catch(load);
        },
      },
    ]);
  }

  async function addRaceFromGpx() {
    if (importing) return;
    setImporting(true);
    try {
      const routeId = await importRaceCourse();
      if (routeId === null) return;
      load();
      planOn(routeId);
    } catch (cause) {
      const text = routesStrings();
      Alert.alert(text.importFailed, cause instanceof Error ? cause.message : text.unexpectedError);
    } finally {
      setImporting(false);
    }
  }

  // Every route with what it is judged on, then searched, filtered and sorted.
  const all = routes ?? [];
  const shown = findRoutes(
    all.map((route) => ({
      ...route,
      loop: isLoop(route),
      start: route.waypoints[0] ?? null,
      runs: records.get(route.id)?.runs ?? 0,
    })),
    { query, filters, sort, here },
  );
  const narrowed = query.trim() !== "" || filters.length > 0;
  const toggle = (filter: RouteFilter) =>
    setFilters((held) => (held.includes(filter) ? held.filter((on) => on !== filter) : [...held, filter]));
  const showAll = () => {
    setQuery("");
    setFilters([]);
  };

  function remove(route: StoredRoute) {
    const text = routesStrings();
    Alert.alert(
      text.deleteTitle,
      text.deleteBody(route.name, formatDistance(route.distanceM)),
      [
        { text: text.cancel, style: "cancel" },
        {
          text: text.delete,
          style: "destructive",
          onPress: () => {
            // A deleted route must stop being the chosen one, or the running
            // screen would keep a setting pointing at nothing.
            if (chosen === route.id) void setRoute(null);
            setRoutes((current) => (current ?? []).filter((item) => item.id !== route.id));
            void deleteArea(route.id);
            void deleteRoute(route.id).catch(load);
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.fill}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{s.title}</Text>
            {routes && routes.length > 0 ? (
              <RunButtonText style={styles.subtitle}>
                {chosen === null ? s.hintNone : s.hintChosen}
              </RunButtonText>
            ) : null}
          </View>
          {/* One way in, said in words. Two bare icons side by side — an
              arrow and a plus — left people guessing which one drew. */}
          {routes && routes.length === 0 ? null : (
            <View style={styles.headActions}>
              <HeaderButton icon="flag-outline" label={s.raceShort} accessibilityLabel={s.addRace} busy={importing} onPress={() => setAddingRace(true)} />
              <HeaderButton icon="add" label={s.newShort} accessibilityLabel={s.drawNew} primary onPress={draw} />
            </View>
          )}
        </View>

        {/* Only once there is something to look through. */}
        {all.length > 1 ? (
          <View style={styles.tools}>
            <View style={styles.search}>
              <Ionicons name="search" size={17} color={colors.subtle} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={s.search}
                placeholderTextColor={colors.subtle}
                returnKeyType="search"
                autoCorrect={false}
                style={styles.searchInput}
                accessibilityLabel={s.search}
              />
              {query ? (
                <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel={s.clearSearch} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color={colors.subtle} />
                </Pressable>
              ) : null}
            </View>
            <ChipRow>
              <Chip
                label={sortName(sort)}
                on
                icon="swap-vertical"
                role="button"
                accessibilityLabel={s.sortBy(sortName(sort))}
                onPress={() => setChoosingSort(true)}
              />
              {ROUTE_FILTERS.map((filter) => (
                <Chip
                  key={filter}
                  label={filterName(filter)}
                  on={filters.includes(filter)}
                  onPress={() => toggle(filter)}
                />
              ))}
            </ChipRow>
            {narrowed ? <Text style={styles.count}>{s.count(shown.length, all.length)}</Text> : null}
          </View>
        ) : null}

        <FlatList
          ref={list}
          data={shown}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          keyExtractor={(route) => String(route.id)}
          contentContainerStyle={{ paddingBottom: tabBarSpace + 60 }}
          ListHeaderComponent={races.length > 0 && !narrowed ? (
            <View style={styles.races}>
              <SectionHeader title={s.upcoming} />
              {races.map((race, index) => {
                const days = daysUntil(race.plan.date, openedAt);
                const when = new Date(race.plan.date).toLocaleString(intlLocale(), {
                  weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
                });
                return (
                  <SwipeToDelete key={race.route.id} label={race.route.name} onDelete={() => removeRace(race)}>
                  <RecordRow
                    first={index === 0}
                    icon="flag-outline"
                    label={race.route.name}
                    detail={s.raceDetail(when, `${formatDistance(race.route.distanceM)} ${distanceUnit()}`)}
                    value={days <= 0 ? s.raceToday : s.raceIn(days)}
                    onPress={() => router.push({ pathname: "/race-plan/[id]", params: { id: String(race.route.id) } })}
                  />
                  </SwipeToDelete>
                );
              })}
            </View>
          ) : null}
          ListEmptyComponent={
            routes === null ? null : all.length > 0 ? (
              <NoMatch message={s.noMatch} onShowAll={showAll} />
            ) : (
              <EmptyState
                actions={[
                  { icon: "add", title: s.draw, detail: s.drawDetail, primary: true, onPress: draw },
                  {
                    icon: "download-outline",
                    title: importing ? s.importing : s.importGpx,
                    detail: s.importGpxDetail,
                    busy: importing,
                    onPress: () => void importGpx(),
                  },
                  { icon: "flag-outline", title: s.planRace, detail: s.planRaceDetail, onPress: () => void addRaceFromGpx() },
                ]}
              />
            )
          }
          renderItem={({ item }) => {
            const on = chosen === item.id;
            return (
              <SwipeToDelete label={item.name} onDelete={() => remove(item)}>
                <View style={styles.card}>
                  {/* The picture opens the route, the way a row of the history
                      opens a run. Everything a list holds should be openable
                      by touching it. */}
                  <Pressable
                    onPress={() => router.push({ pathname: "/route/[id]", params: { id: String(item.id) } })}
                    accessibilityRole="button"
                    accessibilityLabel={s.edit(item.name)}
                    style={({ pressed }) => [styles.body, pressed && styles.pressedRow]}
                  >
                    <RouteLook route={item} />

                    <View style={styles.caption}>
                      <View style={styles.captionText}>
                        <Text style={[styles.name, on && styles.nameOn]} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.detail} numberOfLines={1}>
                          {formatDistance(item.distanceM)} {distanceUnit()} · {isLoop(item) ? s.loop : s.oneWay}
                          {item.place ? ` · ${item.place}` : ""}
                          {on ? s.onMap : ""}
                          {records.has(item.id)
                            ? s.recordTime(formatDuration(records.get(item.id)?.best.durationS ?? 0))
                            : ""}
                        </Text>
                      </View>

                      {/* Choosing it and setting off are one act, so they are
                          one button. Nobody picks a route in order to look at
                          it. */}
                      <Pressable
                        onPress={() => {
                          void setRoute(item.id);
                          router.push("/record");
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={s.run(item.name)}
                        hitSlop={10}
                        style={({ pressed }) => [styles.go, pressed && styles.pressed]}
                      >
                        <Ionicons name="play" size={19} color={colors.accentText} style={styles.play} />
                      </Pressable>
                    </View>
                  </Pressable>
                </View>
              </SwipeToDelete>
            );
          }}
        />
      </View>

      <ChoiceSheet
        visible={choosingSort}
        title={s.sort}
        selected={sort}
        choices={ROUTE_SORTS.map((option) => ({ value: option, label: sortName(option) }))}
        onChoose={setSort}
        onClose={() => setChoosingSort(false)}
      />

      {/* A race is run on a course: the official one from its file, or one
          of the runner's own routes. */}
      <ChoiceSheet<number | "gpx">
        visible={addingRace}
        title={s.addRaceTitle}
        selected={-1}
        choices={[
          { value: "gpx", label: s.raceFromGpx, detail: s.raceFromGpxDetail },
          ...all.slice(0, 6).map((route) => ({
            value: route.id,
            label: s.raceFromRoute(route.name),
            detail: `${s.raceFromRouteDetail} · ${formatDistance(route.distanceM)} ${distanceUnit()}`,
          })),
        ]}
        onChoose={(choice) => (choice === "gpx" ? void addRaceFromGpx() : planOn(choice))}
        onClose={() => setAddingRace(false)}
      />

      {/* Parked off screen, and only ever asked for a picture of a route that
          has none. */}
      <RouteSnapshot ref={camera} />
    </SafeAreaView>
  );
}

const GUTTER = 20;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  headActions: { flexDirection: "row", gap: 8 },
  races: { paddingBottom: 10 },
  head: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8,
    paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 14,
  },
  headText: { flex: 1 },
  title: { color: colors.text, fontSize: 38, fontFamily: font.bold, letterSpacing: -0.4, lineHeight: 42 },
  subtitle: { color: colors.subtle, fontFamily: font.regular, fontSize: 13.5, marginTop: 3 },
  pressed: { opacity: 0.6 },

  tools: { gap: 10, paddingBottom: 12 },
  search: {
    flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: GUTTER,
    paddingHorizontal: 12, height: 40, borderRadius: 10, backgroundColor: colors.sunken,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14.5, fontFamily: font.regular, paddingVertical: 0 },
  count: { color: colors.subtle, fontSize: 12, fontFamily: font.regular, marginHorizontal: GUTTER },

  // The same plain list the history uses, separated by rules rather than by
  // cards: two lists of the same kind of thing should not be set differently.
  // Edge to edge, told apart by a rule rather than by floating on its own
  // surface — the way the history sets its runs, and for the same reason: two
  // lists of the same kind of thing should not be set differently.
  //
  // It is also what makes the swipe look right. A rounded card inset from the
  // margins leaves the red showing as a square band around a shape that is
  // neither, and matching the corners does not fix it: a picture in a box it
  // does not fill never looks like it belongs there.
  //
  // Opaque, because the delete action sits behind it.
  card: {
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline,
  },
  body: { backgroundColor: colors.sunken },
  pressedRow: { opacity: 0.85 },
  preview: { width: "100%", aspectRatio: PREVIEW_RATIO },
  // Only for the routes drawn before there were pictures: the shape alone,
  // centred on the same ground the picture would have covered.
  shapeOnly: { alignItems: "center", justifyContent: "center" },

  // No background of its own: it sits on the card's grey, which is what
  // holds the name and the picture together as one object rather than two
  // things stacked.
  caption: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: GUTTER, paddingVertical: 13,
  },
  captionText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 17, fontFamily: font.semibold, letterSpacing: -0.1 },
  nameOn: { color: colors.accent },
  detail: { color: colors.muted, fontFamily: font.regular, fontSize: 13 },
  go: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center", backgroundColor: colors.accent,
  },
  // A play triangle centred geometrically reads as off-centre: its mass sits
  // left of its box.
  play: { marginLeft: 2 },
});
