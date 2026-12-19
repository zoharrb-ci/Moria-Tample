import { onAuthStateChanged, type User } from 'firebase/auth';
import { Compass } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SpatialAudioEngine } from './audio/spatialAudio';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { ArcadeHUD } from './components/ArcadeHUD';
import { BottomDock } from './components/BottomDock';
import { DialogueCardsModal } from './components/DialogueCardsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IntegrationGateModal } from './components/IntegrationGateModal';
import { JournalModal } from './components/JournalModal';
import { LightboxModal } from './components/LightboxModal';
import { PrintableJournal } from './components/PrintableJournal';
import { RiddlesMapModal } from './components/RiddlesMapModal';
import { SourcesGalleryModal } from './components/SourcesGalleryModal';
import { StationModal } from './components/StationModal';
import { TopBar } from './components/TopBar';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import { STATIONS } from './data/content';
import {
  addCloudReflection,
  auth,
  checkAdminMarker,
  deleteCloudReflection,
  isVerifiedAdminUser,
  loadCloudUserBundle,
  saveCloudProgress,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase';
import { TempleWorldEngine, type ArcadeSnapshot, type NearbyTarget } from './three/TempleWorldEngine';
import type {
  ActiveModal,
  CameraMode,
  Gender,
  HistoricalSource,
  LightingMode,
  ReflectionEntry,
  ReflectionTag,
} from './types';

const STORAGE_KEY = 'temple_escape_room_v2';

interface LocalSnapshot {
  gender: Gender;
  lightingMode: LightingMode;
  completedStations: [boolean, boolean, boolean, boolean];
  riddlesSolved: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  gateUnlocked: boolean;
  reflections: ReflectionEntry[];
}

function loadLocalSnapshot(): LocalSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      return {
        gender: data.gender === 'male' ? 'male' : 'female',
        lightingMode: (Number.isInteger(data.lightingMode) ? data.lightingMode % 4 : 0) as LightingMode,
        completedStations:
          Array.isArray(data.completedStations) && data.completedStations.length === 4
            ? (data.completedStations.map(Boolean) as [boolean, boolean, boolean, boolean])
            : [false, false, false, false],
        riddlesSolved:
          Array.isArray(data.riddlesSolved) && data.riddlesSolved.length === 8
            ? (data.riddlesSolved.map(Boolean) as [
                boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean,
              ])
            : [false, false, false, false, false, false, false, false],
        gateUnlocked: Boolean(data.gateUnlocked),
        reflections: Array.isArray(data.reflections) ? data.reflections : [],
      };
    }
  } catch {
    // ignore corrupted local snapshot
  }
  return {
    gender: 'female',
    lightingMode: 0,
    completedStations: [false, false, false, false],
    riddlesSolved: [false, false, false, false, false, false, false, false],
    gateUnlocked: false,
    reflections: [],
  };
}

function InnerApp() {
  const initial = useRef<LocalSnapshot>(loadLocalSnapshot());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TempleWorldEngine | null>(null);
  const audioRef = useRef<SpatialAudioEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [started, setStarted] = useState(false);
  const [gender, setGender] = useState<Gender>(initial.current.gender);
  const [cameraMode, setCameraMode] = useState<CameraMode>(0);
  const [lightingMode, setLightingMode] = useState<LightingMode>(initial.current.lightingMode);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [completedStations, setCompletedStations] = useState<[boolean, boolean, boolean, boolean]>(
    initial.current.completedStations,
  );
  const [riddlesSolved, setRiddlesSolved] = useState<
    [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean]
  >(initial.current.riddlesSolved);
  const [gateUnlocked, setGateUnlocked] = useState(initial.current.gateUnlocked);
  const [reflections, setReflections] = useState<ReflectionEntry[]>(initial.current.reflections);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [activeStationId, setActiveStationId] = useState<number | null>(null);
  const [zoomedSource, setZoomedSource] = useState<HistoricalSource | null>(null);
  const [nearby, setNearby] = useState<NearbyTarget>(null);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Arcade overlay state
  const [arcadeStationId, setArcadeStationId] = useState<number | null>(null);
  const [arcadeSnapshot, setArcadeSnapshot] = useState<ArcadeSnapshot>({
    progress: 0,
    timeLeft: 120,
    duration: 120,
    lives: 3,
    maxLives: 3,
    stability: 100,
    statusText: '',
  });

  // Firebase auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasAdminMarker, setHasAdminMarker] = useState(false);
  const isAdmin = isVerifiedAdminUser(user, hasAdminMarker);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist local snapshot automatically
  useEffect(() => {
    try {
      const snap: LocalSnapshot = {
        gender,
        lightingMode,
        completedStations,
        riddlesSolved,
        gateUnlocked,
        reflections,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // storage quota full — ignore
    }
  }, [gender, lightingMode, completedStations, riddlesSolved, gateUnlocked, reflections]);

  // Keep latest state accessible in stable refs for engine callbacks
  const stateRef = useRef({
    user,
    gender,
    lightingMode,
    completedStations,
    riddlesSolved,
    gateUnlocked,
    reflections,
    nearby,
    activeModal,
    started,
    arcadeStationId,
  });
  stateRef.current = {
    user,
    gender,
    lightingMode,
    completedStations,
    riddlesSolved,
    gateUnlocked,
    reflections,
    nearby,
    activeModal,
    started,
    arcadeStationId,
  };

  const syncProgressToCloud = useCallback(
    async (
      nextProgress: {
        gender: Gender;
        lightingMode: LightingMode;
        completedStations: [boolean, boolean, boolean, boolean];
        riddlesSolved: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean];
        gateUnlocked: boolean;
      },
      latestRefs: ReflectionEntry[],
    ) => {
      const currentUser = stateRef.current.user;
      if (!currentUser || !currentUser.emailVerified) return;
      try {
        const latest = latestRefs[0];
        await saveCloudProgress(
          currentUser,
          nextProgress,
          latestRefs.length,
          latest?.tag ?? '',
          latest?.text ?? '',
        );
      } catch {
        // Error already logged by handleFirestoreError; keep playing locally
      }
    },
    [],
  );

  const markStationCompleted = useCallback(
    (stationId: number) => {
      setCompletedStations((prev) => {
        if (prev[stationId]) return prev;
        const next: [boolean, boolean, boolean, boolean] = [...prev] as [
          boolean, boolean, boolean, boolean,
        ];
        next[stationId] = true;
        engineRef.current?.setCompletedStations(next);
        void syncProgressToCloud(
          {
            gender: stateRef.current.gender,
            lightingMode: stateRef.current.lightingMode,
            completedStations: next,
            riddlesSolved: stateRef.current.riddlesSolved,
            gateUnlocked: stateRef.current.gateUnlocked,
          },
          stateRef.current.reflections,
        );
        return next;
      });
    },
    [syncProgressToCloud],
  );

  // Initialize Three.js engine & Spatial Audio once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new SpatialAudioEngine();
    audioRef.current = audio;

    const engine = new TempleWorldEngine(container, audio, {
      onNearbyChange: (target) => setNearby(target),
      onInteract: (target) => {
        audioRef.current?.unlock();
        audioRef.current?.playChime(523.25, 0.25, 0.1);
        if (target.type === 'entrance') {
          setActiveStationId(null);
          setActiveModal('entrance');
        } else if (target.type === 'gate') {
          setActiveModal('gate');
        } else {
          setActiveStationId(target.id);
          setActiveModal('station');
        }
      },
      onArcadeUpdate: (snapshot) => {
        setArcadeSnapshot(snapshot);
      },
      onArcadeComplete: (stId) => {
        markStationCompleted(stId);
        showToast(`כל הכבוד! אספתם את ${STATIONS[stId].ringName} (תו: ${STATIONS[stId].codeChar})`);
        window.setTimeout(() => {
          engineRef.current?.exitArcade();
          setArcadeStationId(null);
        }, 1700);
      },
      onArcadeFail: (_stId, reason) => {
        setArcadeStationId(null);
        showToast(`נפסלתם (${reason}) — חזרתם לנקודת ההתחלה של המשחק. קחו נשימה ונסו שוב!`);
      },
      onContextLost: (lost) => setContextLost(lost),
      onToast: (msg) => showToast(msg),
    });

    engine.setGender(initial.current.gender);
    engine.applyLighting(initial.current.lightingMode);
    engine.setCompletedStations(initial.current.completedStations);
    if (initial.current.gateUnlocked) {
      engine.triggerIntegrationEffect3D();
    }
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, [markStationCompleted, showToast]);

  // Pause movement while modals or zoomed images are open
  useEffect(() => {
    engineRef.current?.setPaused(activeModal !== null || zoomedSource !== null);
  }, [activeModal, zoomedSource]);

  // Firebase connection test + auth state listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        const marker = await checkAdminMarker(u.uid);
        setHasAdminMarker(marker);
        try {
          const bundle = await loadCloudUserBundle(u.uid);
          if (bundle.progress) {
            setGender(bundle.progress.gender);
            setLightingMode(bundle.progress.lightingMode);
            setCompletedStations(bundle.progress.completedStations);
            setRiddlesSolved(bundle.progress.riddlesSolved);
            setGateUnlocked(bundle.progress.gateUnlocked);
            engineRef.current?.setGender(bundle.progress.gender);
            engineRef.current?.applyLighting(bundle.progress.lightingMode);
            engineRef.current?.setCompletedStations(bundle.progress.completedStations);
            if (bundle.progress.gateUnlocked) {
              engineRef.current?.triggerIntegrationEffect3D();
            }
          } else {
            // Seed new cloud profile from current local state
            await saveCloudProgress(
              u,
              {
                gender: stateRef.current.gender,
                lightingMode: stateRef.current.lightingMode,
                completedStations: stateRef.current.completedStations,
                riddlesSolved: stateRef.current.riddlesSolved,
                gateUnlocked: stateRef.current.gateUnlocked,
              },
              stateRef.current.reflections.length,
              stateRef.current.reflections[0]?.tag ?? '',
              stateRef.current.reflections[0]?.text ?? '',
            );
          }
          if (bundle.reflections.length > 0) {
            setReflections(bundle.reflections);
          }
        } catch {
          showToast('החיבור לענן זמנית לא זמין — ההתקדמות נשמרת מקומית');
        }
      } else {
        setHasAdminMarker(false);
      }
    });
    return unsub;
  }, [showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('התחברתם בהצלחה — סנכרון הענן פעיל');
    } catch {
      showToast('ההתחברות בוטלה או לא הצליחה');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setHasAdminMarker(false);
    showToast('יצאתם מהחשבון');
  };

  const handleStart = () => {
    audioRef.current?.unlock();
    audioRef.current?.playChime(440, 0.45, 0.14);
    setStarted(true);
    engineRef.current?.setStarted(true);
  };

  const handleGenderChange = (g: Gender) => {
    setGender(g);
    engineRef.current?.setGender(g);
    void syncProgressToCloud(
      { gender: g, lightingMode, completedStations, riddlesSolved, gateUnlocked },
      reflections,
    );
  };

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next = ((prev + 1) % 3) as CameraMode;
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleCycleLighting = useCallback(() => {
    setLightingMode((prev) => {
      const next = ((prev + 1) % 4) as LightingMode;
      engineRef.current?.applyLighting(next);
      void syncProgressToCloud(
        {
          gender: stateRef.current.gender,
          lightingMode: next,
          completedStations: stateRef.current.completedStations,
          riddlesSolved: stateRef.current.riddlesSolved,
          gateUnlocked: stateRef.current.gateUnlocked,
        },
        stateRef.current.reflections,
      );
      return next;
    });
  }, [syncProgressToCloud]);

  const handleToggleMute = () => {
    audioRef.current?.unlock();
    setMuted((m) => {
      const next = !m;
      audioRef.current?.setMuted(next);
      return next;
    });
  };

  const handleVolumeChange = (v: number) => {
    audioRef.current?.unlock();
    setVolume(v);
    if (v > 0 && muted) {
      setMuted(false);
      audioRef.current?.setMuted(false);
    }
    audioRef.current?.setVolume(v);
  };

  const triggerNearby = useCallback(() => {
    const n = stateRef.current.nearby;
    if (!n) return;
    audioRef.current?.unlock();
    if (n.type === 'entrance') {
      setActiveStationId(null);
      setActiveModal('entrance');
    } else if (n.type === 'gate') {
      setActiveModal('gate');
    } else {
      setActiveStationId(n.id);
      setActiveModal('station');
    }
  }, []);

  const handleSolveRiddle = (
    riddleNumber: number,
    isCorrect: boolean,
    stationId: number | null,
  ) => {
    audioRef.current?.unlock();
    if (!isCorrect) {
      audioRef.current?.playError();
      return;
    }
    audioRef.current?.playSuccess();
    setRiddlesSolved((prev) => {
      const next = [...prev] as [
        boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean,
      ];
      next[riddleNumber - 1] = true;

      let nextStations = stateRef.current.completedStations;
      if (stationId !== null && !nextStations[stationId]) {
        nextStations = [...nextStations] as [boolean, boolean, boolean, boolean];
        nextStations[stationId] = true;
        setCompletedStations(nextStations);
        engineRef.current?.setCompletedStations(nextStations);
      }

      void syncProgressToCloud(
        {
          gender: stateRef.current.gender,
          lightingMode: stateRef.current.lightingMode,
          completedStations: nextStations,
          riddlesSolved: next,
          gateUnlocked: stateRef.current.gateUnlocked,
        },
        stateRef.current.reflections,
      );
      return next;
    });
    showToast(
      stationId !== null
        ? `נכון! חידה ${riddleNumber} הושלמה · נאספה ${STATIONS[stationId].ringName}`
        : `נכון! חידה ${riddleNumber} הושלמה`,
    );
  };

  const handleSaveReflection = (
    tag: ReflectionTag,
    title: string,
    text: string,
    riddleNumber: number,
  ) => {
    const id = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const entry: ReflectionEntry = {
      id,
      ownerId: user?.uid ?? 'local',
      tag,
      title,
      text,
      riddleNumber,
      createdAtMs: Date.now(),
      synced: Boolean(user?.emailVerified),
    };
    const nextList = [entry, ...reflections];
    setReflections(nextList);

    if (user && user.emailVerified) {
      void addCloudReflection(
        user,
        { id, tag, title, text, riddleNumber },
        { gender, lightingMode, completedStations, riddlesSolved, gateUnlocked },
        nextList.length,
      )
        .then(() => showToast('התובנה נשמרה וסונכרנה לענן'))
        .catch(() => showToast('התובנה נשמרה מקומית במכשיר'));
    } else {
      showToast('התובנה נשמרה ביומן המקומי');
    }
  };

  const handleDeleteReflection = (id: string) => {
    const nextList = reflections.filter((r) => r.id !== id);
    setReflections(nextList);
    if (user && user.emailVerified) {
      void deleteCloudReflection(user.uid, id).catch(() => {});
    }
    void syncProgressToCloud(
      { gender, lightingMode, completedStations, riddlesSolved, gateUnlocked },
      nextList,
    );
    showToast('הרשומה נמחקה');
  };

  const handleLaunchArcade = (stationId: number) => {
    audioRef.current?.unlock();
    setActiveModal(null);
    setArcadeStationId(stationId);
    const dur = stationId === 0 ? 120 : 90;
    setArcadeSnapshot({
      progress: 0,
      timeLeft: dur,
      duration: dur,
      lives: 3,
      maxLives: 3,
      stability: 100,
      statusText: STATIONS[stationId].arcadeInstruction,
    });
    engineRef.current?.startArcade(stationId);
  };

  const handleRestartArcade = () => {
    if (arcadeStationId === null) return;
    engineRef.current?.startArcade(arcadeStationId);
  };

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCameraAngle();
    showToast('זווית הראייה אופסה');
  }, [showToast]);

  const handleExitArcade = () => {
    engineRef.current?.exitArcade();
    setArcadeStationId(null);
  };

  const handleUnlockGate = () => {
    audioRef.current?.unlock();
    setGateUnlocked(true);
    const nextRiddles = [...riddlesSolved] as [
      boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean,
    ];
    nextRiddles[7] = true;
    setRiddlesSolved(nextRiddles);
    engineRef.current?.triggerIntegrationEffect3D();
    void syncProgressToCloud(
      { gender, lightingMode, completedStations, riddlesSolved: nextRiddles, gateUnlocked: true },
      reflections,
    );
    showToast('הצופן נכון! עמוד האור ואיחוד 4 הטבעות הופעלו מעל הר המוריה');
  };

  const handleTeleport = (target: 'entrance' | 'gate' | number) => {
    engineRef.current?.teleportNear(target);
    setActiveModal(null);
    audioRef.current?.unlock();
    audioRef.current?.playChime(523.25, 0.25, 0.1);
    if (target === 'entrance') {
      setActiveStationId(null);
      setActiveModal('entrance');
    } else if (target === 'gate') {
      setActiveModal('gate');
    } else {
      setActiveStationId(target);
      setActiveModal('station');
    }
  };

  const handleCopyJournal = () => {
    if (reflections.length === 0) {
      showToast('היומן עדיין ריק');
      return;
    }
    const text = reflections
      .map(
        (e) =>
          `${e.title} (${e.tag} · ${new Date(e.createdAtMs).toLocaleString('he-IL')})\n${e.text}`,
      )
      .join('\n\n');
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => showToast('תוכן היומן הועתק ללוח'))
        .catch(() => showToast('לא ניתן להעתיק אוטומטית'));
    }
  };

  const handlePrintPDF = () => {
    window.print();
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Escape') {
        if (zoomedSource) setZoomedSource(null);
        else if (activeModal) setActiveModal(null);
        else if (arcadeStationId !== null) handleExitArcade();
        return;
      }
      if (!stateRef.current.started) return;
      if (e.code === 'KeyC') handleCycleCamera();
      else if (e.code === 'KeyR') handleResetCamera();
      else if (e.code === 'KeyH') setDockCollapsed((c) => !c);
      else if (e.code === 'KeyE' && !stateRef.current.activeModal && stateRef.current.arcadeStationId === null) {
        triggerNearby();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, arcadeStationId, handleCycleCamera, handleResetCamera, triggerNearby, zoomedSource]);

  const riddlesSolvedCount = riddlesSolved.filter(Boolean).length;
  const completedStationsCount = completedStations.filter(Boolean).length;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1421]" dir="rtl">
      {/* Isolated WebGL canvas mount container */}
      <div
        ref={mountRef}
        className="no-print fixed inset-0 w-full h-full z-0"
        aria-label="עולם תלת־ממדי של הר המוריה ובית המקדש"
      />

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className="no-print fixed inset-0 z-50 bg-[#0d1421]/95 flex items-center justify-center p-6">
          <div className="hud-surface-strong rounded-2xl p-6 max-w-sm text-center space-y-3">
            <h2 className="font-display text-xl font-bold text-amber-300">שחזור התצוגה התלת־ממדית</h2>
            <p className="text-xs text-stone-300">החיבור למנוע הגרפי הופסק זמנית. רעננו את העמוד במידת הצורך.</p>
          </div>
        </div>
      )}

      {/* Welcome Overlay */}
      {!started && (
        <WelcomeOverlay
          gender={gender}
          onGenderChange={handleGenderChange}
          user={user}
          authReady={authReady}
          onSignIn={() => void handleSignIn()}
          onStart={handleStart}
        />
      )}

      {/* Active Game Chrome */}
      {started && (
        <>
          <TopBar
            completedStations={completedStations}
            riddlesSolvedCount={riddlesSolvedCount}
            gateUnlocked={gateUnlocked}
            user={user}
            isAdmin={isAdmin}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
          />

          {/* Subtle control hint (desktop only) */}
          {arcadeStationId === null && !activeModal && (
            <div className="no-print hidden lg:block fixed top-16 left-4 z-10 text-[11px] text-stone-200/80 bg-[#0d1421]/70 px-3 py-1.5 rounded-lg border hairline-divider pointer-events-none">
              תנועה: חיצי מקלדת / WASD / לחיצה על הקרקע · זווית ראייה: גרירת עכבר וגלגלת · אינטראקציה: E · מצלמה: C · איפוס: R · סרגל: H
            </div>
          )}

          {/* Contextual Interact Prompt */}
          {nearby && arcadeStationId === null && !activeModal && (
            <div className="no-print fixed bottom-24 sm:bottom-24 inset-x-0 z-20 flex justify-center px-4 pointer-events-none">
              <button
                type="button"
                onClick={triggerNearby}
                className="pointer-events-auto flex items-center gap-2.5 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-2xl transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{nearby.label}</span>
                <span className="text-xs font-semibold bg-slate-950/15 px-2 py-0.5 rounded-md">
                  E
                </span>
              </button>
            </div>
          )}

          {/* Collapsible Bottom Control Dock */}
          {arcadeStationId === null && (
            <BottomDock
              collapsed={dockCollapsed}
              onToggleCollapsed={() => setDockCollapsed((c) => !c)}
              cameraMode={cameraMode}
              onCycleCamera={handleCycleCamera}
              onResetCamera={handleResetCamera}
              lightingMode={lightingMode}
              onCycleLighting={handleCycleLighting}
              muted={muted}
              onToggleMute={handleToggleMute}
              volume={volume}
              onVolumeChange={handleVolumeChange}
              journalCount={reflections.length}
              onOpenRiddles={() => setActiveModal('riddles')}
              onOpenDialogue={() => setActiveModal('dialogue')}
              onOpenGallery={() => setActiveModal('gallery')}
              onOpenJournal={() => setActiveModal('journal')}
              onOpenAdmin={() => setActiveModal('admin')}
              onTouchMove={(fwd, turn) => engineRef.current?.setTouchInput(fwd, turn)}
            />
          )}

          {/* Arcade Mini-Game Overlay */}
          {arcadeStationId !== null && (
            <ArcadeHUD
              stationId={arcadeStationId}
              snapshot={arcadeSnapshot}
              onHoldStone={(active) => engineRef.current?.setHoldStone(active)}
              onLockLayer={() => engineRef.current?.lockFoundationLayer()}
              onReplaySimon={() => engineRef.current?.replaySimonSequence()}
              onSimonPad={(idx) => engineRef.current?.pressSimonPad(idx)}
              onRestart={handleRestartArcade}
              onExit={handleExitArcade}
            />
          )}
        </>
      )}

      {/* Modals */}
      {(activeModal === 'entrance' || (activeModal === 'station' && activeStationId !== null)) && (
        <StationModal
          station={activeModal === 'entrance' ? null : STATIONS[activeStationId!]}
          riddlesSolved={riddlesSolved}
          stationCompleted={
            activeModal === 'entrance'
              ? Boolean(riddlesSolved[0])
              : Boolean(completedStations[activeStationId!])
          }
          onSolveRiddle={handleSolveRiddle}
          onSaveReflection={handleSaveReflection}
          onLaunchArcade={handleLaunchArcade}
          onZoomSource={(s) => setZoomedSource(s)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'gate' && (
        <IntegrationGateModal
          completedStations={completedStations}
          gateUnlocked={gateUnlocked}
          onUnlockGate={handleUnlockGate}
          onSaveReflection={handleSaveReflection}
          onPrintJournal={handlePrintPDF}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'dialogue' && (
        <DialogueCardsModal
          onZoomSource={(s) => setZoomedSource(s)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'gallery' && (
        <SourcesGalleryModal
          onZoomSource={(s) => setZoomedSource(s)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'riddles' && (
        <RiddlesMapModal
          riddlesSolved={riddlesSolved}
          completedStations={completedStations}
          gateUnlocked={gateUnlocked}
          onTeleport={handleTeleport}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'journal' && (
        <JournalModal
          entries={reflections}
          isCloudSynced={Boolean(user?.emailVerified)}
          onDeleteEntry={handleDeleteReflection}
          onCopyAll={handleCopyJournal}
          onPrintPDF={handlePrintPDF}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'admin' && (
        <AdminDashboardModal
          user={user}
          isAdmin={isAdmin}
          onSignIn={() => void handleSignIn()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {zoomedSource && (
        <LightboxModal source={zoomedSource} onClose={() => setZoomedSource(null)} />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed top-20 left-1/2 -translate-x-1/2 z-50 hud-surface-strong px-5 py-2.5 rounded-xl text-sm font-semibold text-amber-200 shadow-2xl whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}

      {/* Hidden-on-screen / Visible-on-print RTL PDF Export */}
      <PrintableJournal
        learnerName={user?.displayName || user?.email || 'אורח/ת'}
        completedStationsCount={completedStationsCount}
        riddlesSolvedCount={riddlesSolvedCount}
        gateUnlocked={gateUnlocked}
        entries={reflections}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <InnerApp />
    </ErrorBoundary>
  );
}
