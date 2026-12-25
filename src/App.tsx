/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal, type AccountTab } from './components/AccountModal.tsx';
import { GameplayHud } from './components/GameplayHud.tsx';
import { JoinRoomModal } from './components/JoinRoomModal.tsx';
import { MatchmakingOverlay } from './components/MatchmakingOverlay.tsx';
import { ResultsModal } from './components/ResultsModal.tsx';
import { RoomLobby } from './components/RoomLobby.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TitleMenu } from './components/TitleMenu.tsx';
import { ArenaMount } from './game/ArenaMount.tsx';
import { soundEngine } from './game/audio.ts';
import type { ColorClashScene, HudSnapshot, SceneCallbacks } from './game/ColorClashScene.ts';
import { getGameSocket } from './game/socketClient.ts';
import {
  loadGuestToken,
  loadLocalProfile,
  loadRoomSession,
  loadUserSettings,
  recordMatchIntoProfile,
  saveGuestToken,
  saveLocalProfile,
  saveRoomSession,
  saveUserSettings,
} from './game/storage.ts';
import { apiFetch, auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import { DEFAULT_GAME_CONFIG } from './shared/constants.ts';
import type {
  DailyChallengeStatus,
  MatchHistoryItem,
  PlayerAccountSummary,
} from './shared/progression.ts';
import type {
  CharacterId,
  LocalProfile,
  MapId,
  MatchResult,
  PlayerInputPayload,
  RoomSnapshot,
  UserSettings,
} from './shared/types.ts';

type ScreenState = 'menu' | 'lobby' | 'playing' | 'results';

export default function App() {
  const sceneRef = useRef<ColorClashScene | null>(null);
  const socketRef = useRef(getGameSocket());

  const [screen, setScreen] = useState<ScreenState>('menu');
  const [isOnline, setIsOnline] = useState(false);
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);

  const [profile, setProfile] = useState<LocalProfile>(() => loadLocalProfile());
  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [practiceBotCount, setPracticeBotCount] = useState<number>(3);

  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'lobby',
    countdownRemainingSec: 0,
    timeRemainingMs: DEFAULT_GAME_CONFIG.durationSec * 1000,
    totalPaintableTiles: 850,
    players: [],
    localPlayerId: null,
    paused: false,
  });

  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<AccountTab>('profile');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Persistent PostgreSQL account & progression state
  const [account, setAccount] = useState<PlayerAccountSummary | null>(null);
  const [unlockedAchievements, setUnlockedAchievements] = useState<string[]>([]);
  const [dailyChallenges, setDailyChallenges] = useState<DailyChallengeStatus[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchHistoryItem[]>([]);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const guestTokenRef = useRef<string | null>(loadGuestToken());
  const profileSyncTimerRef = useRef<number | null>(null);

  const [queueStatus, setQueueStatus] = useState<{
    inQueue: boolean;
    queueSize: number;
    minPlayers: number;
    countdownSec: number | null;
  }>({
    inQueue: false,
    queueSize: 0,
    minPlayers: DEFAULT_GAME_CONFIG.minPlayers,
    countdownSec: null,
  });

  const applyAccountPayload = useCallback(
    (data: {
      account: PlayerAccountSummary;
      unlockedAchievements: string[];
      dailyChallenges: DailyChallengeStatus[];
      recentMatches: MatchHistoryItem[];
      guestToken?: string;
    }) => {
      setAccount(data.account);
      setUnlockedAchievements(data.unlockedAchievements);
      setDailyChallenges(data.dailyChallenges);
      setRecentMatches(data.recentMatches);
      if (data.guestToken) {
        guestTokenRef.current = data.guestToken;
        saveGuestToken(data.guestToken);
      }
      setProfile((prev) => {
        const next: LocalProfile = {
          ...prev,
          displayName: data.account.displayName,
          characterId: (data.account.characterId as CharacterId) || prev.characterId,
          matchesPlayed: data.account.matchesPlayed,
          wins: data.account.wins,
          bestTerritoryPct: data.account.bestTerritoryPct,
          totalTilesCaptured: data.account.totalTilesCaptured,
        };
        saveLocalProfile(next);
        return next;
      });
    },
    []
  );

  const refreshAccount = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        const res = await apiFetch('/api/account/me');
        if (res.ok) {
          applyAccountPayload(await res.json());
          return;
        }
        const syncRes = await apiFetch('/api/account/sync', {
          method: 'POST',
          body: JSON.stringify({
            guestTokenToUpgrade: guestTokenRef.current ?? undefined,
            characterId: profileRef.current.characterId,
          }),
        });
        if (syncRes.ok) {
          guestTokenRef.current = null;
          saveGuestToken(null);
          applyAccountPayload(await syncRes.json());
        }
        return;
      }

      const res = await fetch('/api/account/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestToken: guestTokenRef.current ?? undefined,
          displayName: profileRef.current.displayName,
          characterId: profileRef.current.characterId,
        }),
      });
      if (res.ok) {
        applyAccountPayload(await res.json());
      }
    } catch {
      // Keep playable even if account request fails transiently
    }
  }, [applyAccountPayload]);

  const getSocketAuthTokens = useCallback(async () => {
    const user = auth.currentUser;
    if (user) {
      try {
        const firebaseIdToken = await user.getIdToken();
        return { firebaseIdToken };
      } catch {
        // fall through to guest token
      }
    }
    return guestTokenRef.current ? { guestToken: guestTokenRef.current } : {};
  }, []);

  // Listen for Firebase Auth state and hydrate persistent PostgreSQL profile
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const res = await apiFetch('/api/account/sync', {
            method: 'POST',
            body: JSON.stringify({
              guestTokenToUpgrade: guestTokenRef.current ?? undefined,
              characterId: profileRef.current.characterId,
            }),
          });
          if (res.ok) {
            guestTokenRef.current = null;
            saveGuestToken(null);
            applyAccountPayload(await res.json());
            setAuthError(null);
          }
        } catch {
          setAuthError('Could not sync Google account.');
        }
      } else {
        void refreshAccount();
      }
    });
    return () => unsub();
  }, [applyAccountPayload, refreshAccount]);

  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await logOut();
      setAccount(null);
    } catch {
      setAuthError('Unable to sign out right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  const scheduleProfileSync = useCallback((updates: { displayName?: string; characterId?: CharacterId }) => {
    if (profileSyncTimerRef.current) {
      window.clearTimeout(profileSyncTimerRef.current);
    }
    profileSyncTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch(
          '/api/account/profile',
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          },
          guestTokenRef.current
        );
        if (res.ok) {
          applyAccountPayload(await res.json());
        }
      } catch {
        // ignore transient network error
      }
    }, 450);
  }, [applyAccountPayload]);

  // Sync audio engine preferences
  useEffect(() => {
    soundEngine.configure({
      soundEnabled: settings.soundEnabled,
      musicEnabled: settings.musicEnabled,
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
    });
    saveUserSettings(settings);
    if (screen === 'playing' && settings.soundEnabled && settings.musicEnabled) {
      soundEngine.startMusic();
    } else if (screen !== 'playing') {
      soundEngine.stopMusic();
    }
  }, [settings, screen]);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Track refs for socket listener closures
  const localPlayerIdRef = useRef<string | null>(null);
  const isOnlineRef = useRef(false);
  const profileRef = useRef(profile);
  localPlayerIdRef.current = localPlayerId;
  isOnlineRef.current = isOnline;
  profileRef.current = profile;

  // Latest online match, kept in case Phaser is still loading when it arrives
  const pendingOnlineRef = useRef<{ room: RoomSnapshot; playerId: string } | null>(null);

  // Update refs immediately: the next socket event can arrive before React re-renders
  const markOnline = useCallback((nextRoom: RoomSnapshot, playerId: string) => {
    isOnlineRef.current = true;
    localPlayerIdRef.current = playerId;
    pendingOnlineRef.current = { room: nextRoom, playerId };
  }, []);

  // Bind Socket.IO events once
  useEffect(() => {
    const socket = socketRef.current;

    const handleConnect = () => {
      setOnlineConnected(true);
      // Reclaim our seat on every connect: page load AND automatic network reconnects
      const saved = loadRoomSession();
      if (saved) {
        socket.emit(
          'room:reconnect',
          { roomCode: saved.roomCode, playerToken: saved.playerToken },
          (res) => {
            if (res.ok && res.room && res.playerId) {
              markOnline(res.room, res.playerId);
              setIsOnline(true);
              setRoom(res.room);
              setLocalPlayerId(res.playerId);
              if (res.room.phase === 'lobby') {
                setScreen('lobby');
              } else if (res.room.phase === 'finished' && res.room.result) {
                setMatchResult(res.room.result);
                setScreen('results');
              } else {
                setScreen('playing');
                sceneRef.current?.enterOnlineMode(res.room, res.playerId);
              }
            } else {
              saveRoomSession(null);
              if (isOnlineRef.current) {
                isOnlineRef.current = false;
                pendingOnlineRef.current = null;
                setIsOnline(false);
                setRoom(null);
                setLocalPlayerId(null);
                setMatchResult(null);
                setErrorMsg(res.error ?? 'You lost your place in the room.');
                setScreen('menu');
                sceneRef.current?.startShowcase();
              }
            }
          }
        );
      }
    };

    const handleDisconnect = () => {
      setOnlineConnected(false);
      setPingMs(null);
    };

    const handleRoomSnapshot = (snapshot: RoomSnapshot) => {
      setRoom(snapshot);
      if (!isOnlineRef.current) return;

      const myId = localPlayerIdRef.current;
      if (snapshot.phase === 'lobby') {
        setScreen('lobby');
      } else if (snapshot.phase === 'countdown' || snapshot.phase === 'playing') {
        setMatchResult(null);
        setScreen('playing');
        if (myId) {
          sceneRef.current?.enterOnlineMode(snapshot, myId);
        }
      } else if (snapshot.phase === 'finished' && snapshot.result) {
        setMatchResult(snapshot.result);
        setScreen('results');
      }
    };

    const handleGameTick = (delta: Parameters<ColorClashScene['applyOnlineTick']>[0]) => {
      sceneRef.current?.applyOnlineTick(delta);
    };

    const handleGameFinished = (result: MatchResult) => {
      setMatchResult(result);
      setScreen('results');
      soundEngine.stopMusic();
      soundEngine.playVictory();
      const myId = localPlayerIdRef.current;
      if (myId) {
        const next = recordMatchIntoProfile(profileRef.current, result, myId);
        setProfile(next);
      }
      // Refresh authoritative stats, rating, challenges, and achievements saved by server
      window.setTimeout(() => {
        void refreshAccount();
      }, 650);
    };

    const handleQueueStatus = (status: typeof queueStatus) => {
      setQueueStatus(status);
    };

    const handleMatched = (payload: {
      room: RoomSnapshot;
      playerId: string;
      playerToken: string;
    }) => {
      setQueueStatus((q) => ({ ...q, inQueue: false, countdownSec: null }));
      saveRoomSession({
        roomCode: payload.room.roomCode,
        playerToken: payload.playerToken,
        playerId: payload.playerId,
      });
      markOnline(payload.room, payload.playerId);
      setIsOnline(true);
      setRoom(payload.room);
      setLocalPlayerId(payload.playerId);
      setMatchResult(null);
      setErrorMsg(null);
      setScreen('playing');
      sceneRef.current?.enterOnlineMode(payload.room, payload.playerId);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('room:snapshot', handleRoomSnapshot);
    socket.on('game:tick', handleGameTick);
    socket.on('game:finished', handleGameFinished);
    socket.on('matchmaking:status', handleQueueStatus);
    socket.on('matchmaking:matched', handleMatched);

    if (socket.connected) {
      handleConnect();
    }

    const pingTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit('net:ping', performance.now(), (sentAt) => {
          setPingMs(Math.round(performance.now() - sentAt));
        });
      }
    }, 3000);

    return () => {
      window.clearInterval(pingTimer);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('room:snapshot', handleRoomSnapshot);
      socket.off('game:tick', handleGameTick);
      socket.off('game:finished', handleGameFinished);
      socket.off('matchmaking:status', handleQueueStatus);
      socket.off('matchmaking:matched', handleMatched);
    };
  }, [markOnline, refreshAccount]);

  const handleSceneReady = useCallback((scene: ColorClashScene) => {
    sceneRef.current = scene;
    const pending = pendingOnlineRef.current;
    if (pending && ['countdown', 'playing'].includes(pending.room.phase)) {
      scene.enterOnlineMode(pending.room, pending.playerId);
    }
  }, []);

  const handleSendInput = useCallback((input: PlayerInputPayload) => {
    if (isOnlineRef.current) {
      socketRef.current.emit('game:input', input);
    }
  }, []);

  const handlePracticeFinished = useCallback(
    (result: MatchResult, myId: string | null) => {
      soundEngine.stopMusic();
      setMatchResult(result);
      setScreen('results');
      if (myId) {
        setProfile((prev) => recordMatchIntoProfile(prev, result, myId));
        // Persist Solo Practice match to PostgreSQL for XP, daily challenges, achievements & history
        void apiFetch(
          '/api/matches/practice',
          {
            method: 'POST',
            body: JSON.stringify({
              matchId: result.matchId,
              mapId: result.mapId,
              durationSec: result.durationSec,
              totalPaintableTiles: result.totalPaintableTiles,
              isDraw: result.isDraw,
              localPlayerId: myId,
              entries: result.entries.map((e) => ({
                playerId: e.playerId,
                name: e.name,
                characterId: e.characterId,
                isBot: e.isBot,
                rank: e.rank,
                tilesOwned: e.tilesOwned,
                territoryPct: e.territoryPct,
                tilesCaptured: e.tilesCaptured,
                tilesStolen: e.tilesStolen,
                powerUpsUsed: e.powerUpsUsed,
              })),
            }),
          },
          guestTokenRef.current
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.account) applyAccountPayload(data);
          })
          .catch(() => {
            // non-fatal
          });
      }
    },
    [applyAccountPayload]
  );

  const handlePauseToggle = useCallback(() => {
    if (isOnlineRef.current) return;
    setHud((prev) => {
      const nextPaused = !prev.paused;
      sceneRef.current?.setPaused(nextPaused);
      return { ...prev, paused: nextPaused };
    });
  }, []);

  const sceneCallbacks = useMemo<SceneCallbacks>(
    () => ({
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMatchFinished: handlePracticeFinished,
      onSendInput: handleSendInput,
      onPauseToggle: handlePauseToggle,
    }),
    [handlePracticeFinished, handleSendInput, handlePauseToggle]
  );

  const handleNameChange = (name: string) => {
    const next = { ...profile, displayName: name };
    setProfile(next);
    saveLocalProfile(next);
    const trimmed = name.trim();
    if (trimmed.length >= 1) {
      scheduleProfileSync({ displayName: trimmed });
    }
  };

  const handleSelectProfileCharacter = (characterId: CharacterId) => {
    soundEngine.unlock();
    soundEngine.playButtonClick();
    const next = { ...profile, characterId };
    setProfile(next);
    saveLocalProfile(next);
    scheduleProfileSync({ characterId });
  };

  const handleToggleSound = () => {
    soundEngine.unlock();
    setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
  };

  const safeDisplayName = profile.displayName.trim() || 'Player';

  const handleStartPractice = () => {
    soundEngine.unlock();
    soundEngine.playButtonClick();
    setErrorMsg(null);
    setIsOnline(false);
    setRoom(null);
    setLocalPlayerId('local-player');
    setMatchResult(null);
    setScreen('playing');
    sceneRef.current?.startPracticeMatch({
      playerName: safeDisplayName,
      characterId: profile.characterId,
      botCount: practiceBotCount,
      difficulty: settings.botDifficulty,
      durationSec: settings.preferredDurationSec,
      mapId: settings.preferredMapId,
    });
    if (settings.soundEnabled && settings.musicEnabled) {
      soundEngine.startMusic();
    }
  };

  const handleCreateRoom = async () => {
    soundEngine.unlock();
    soundEngine.playButtonClick();
    setErrorMsg(null);
    const authTokens = await getSocketAuthTokens();
    socketRef.current.emit(
      'room:create',
      {
        playerName: safeDisplayName,
        characterId: profile.characterId,
        durationSec: settings.preferredDurationSec,
        mapId: settings.preferredMapId,
        maxPlayers: DEFAULT_GAME_CONFIG.maxPlayers,
        ...authTokens,
      },
      (res) => {
        if (res.ok && res.room && res.playerId && res.playerToken) {
          saveRoomSession({
            roomCode: res.room.roomCode,
            playerToken: res.playerToken,
            playerId: res.playerId,
          });
          markOnline(res.room, res.playerId);
          setIsOnline(true);
          setRoom(res.room);
          setLocalPlayerId(res.playerId);
          setScreen('lobby');
        } else {
          setErrorMsg(res.error ?? 'Could not create room.');
        }
      }
    );
  };

  const handleJoinRoom = async (roomCode: string) => {
    soundEngine.unlock();
    soundEngine.playButtonClick();
    setErrorMsg(null);
    const saved = loadRoomSession();
    const authTokens = await getSocketAuthTokens();
    socketRef.current.emit(
      'room:join',
      {
        roomCode,
        playerName: safeDisplayName,
        characterId: profile.characterId,
        ...(saved?.roomCode === roomCode ? { playerToken: saved.playerToken } : {}),
        ...authTokens,
      },
      (res) => {
        if (res.ok && res.room && res.playerId && res.playerToken) {
          saveRoomSession({
            roomCode: res.room.roomCode,
            playerToken: res.playerToken,
            playerId: res.playerId,
          });
          setJoinOpen(false);
          markOnline(res.room, res.playerId);
          setIsOnline(true);
          setRoom(res.room);
          setLocalPlayerId(res.playerId);
          if (res.room.phase === 'lobby') {
            setScreen('lobby');
          } else {
            setScreen('playing');
            sceneRef.current?.enterOnlineMode(res.room, res.playerId);
          }
        } else {
          setErrorMsg(res.error ?? 'Unable to join room.');
        }
      }
    );
  };

  const handleQuickMatch = async () => {
    soundEngine.unlock();
    soundEngine.playButtonClick();
    setErrorMsg(null);
    const authTokens = await getSocketAuthTokens();
    socketRef.current.emit(
      'matchmaking:join',
      {
        playerName: safeDisplayName,
        characterId: profile.characterId,
        ...authTokens,
      },
      (res) => {
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Could not join matchmaking.');
        }
      }
    );
  };

  const handleCancelQueue = () => {
    socketRef.current.emit('matchmaking:leave');
    setQueueStatus((q) => ({ ...q, inQueue: false, countdownSec: null }));
  };

  const handleLeaveToMenu = () => {
    soundEngine.playButtonClick();
    soundEngine.stopMusic();
    if (isOnline) {
      socketRef.current.emit('room:leave');
      saveRoomSession(null);
    }
    isOnlineRef.current = false;
    pendingOnlineRef.current = null;
    setIsOnline(false);
    setRoom(null);
    setLocalPlayerId(null);
    setMatchResult(null);
    setErrorMsg(null);
    setScreen('menu');
    sceneRef.current?.startShowcase();
  };

  const handleRematch = () => {
    soundEngine.playButtonClick();
    if (isOnline) {
      socketRef.current.emit('room:rematch', (res) => {
        if (!res?.ok && res?.error) {
          setErrorMsg(res.error);
        }
      });
    } else {
      handleStartPractice();
    }
  };

  // Rematch counts for online rooms
  const onlineHumans = room ? room.players.filter((p) => !p.isBot && p.connected) : [];
  const rematchReadyCount = onlineHumans.filter((p) => p.wantsRematch).length;
  const myRoomPlayer = room?.players.find((p) => p.id === localPlayerId);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0F172A]">
      {/* Isolated 60fps Phaser 3 Canvas */}
      <ArenaMount callbacks={sceneCallbacks} onReady={handleSceneReady} />

      {/* Title Screen floating over the live animated arena */}
      {screen === 'menu' && (
        <TitleMenu
          profile={profile}
          account={account}
          soundEnabled={settings.soundEnabled}
          onlineConnected={onlineConnected}
          errorMsg={errorMsg}
          onNameChange={handleNameChange}
          onSelectCharacter={handleSelectProfileCharacter}
          onQuickMatch={handleQuickMatch}
          onCreateRoom={handleCreateRoom}
          onOpenJoin={() => {
            setErrorMsg(null);
            setJoinOpen(true);
          }}
          onStartPractice={handleStartPractice}
          onToggleSound={handleToggleSound}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAccount={(tab) => {
            setAccountTab(tab);
            setAccountOpen(true);
            void refreshAccount();
          }}
        />
      )}

      {/* Private Multiplayer Lobby */}
      {screen === 'lobby' && room && localPlayerId && (
        <RoomLobby
          room={room}
          localPlayerId={localPlayerId}
          errorMsg={errorMsg}
          onSelectCharacter={(characterId) => {
            socketRef.current.emit('room:selectCharacter', { characterId }, (res) => {
              if (!res?.ok && res?.error) setErrorMsg(res.error);
              else setErrorMsg(null);
            });
          }}
          onUpdateConfig={(updates: { durationSec?: 60 | 120 | 180; mapId?: MapId }) => {
            socketRef.current.emit('room:updateConfig', updates, (res) => {
              if (!res?.ok && res?.error) setErrorMsg(res.error);
              else setErrorMsg(null);
            });
          }}
          onAddBot={() => {
            socketRef.current.emit('room:addBot', (res) => {
              if (!res?.ok && res?.error) setErrorMsg(res.error);
              else setErrorMsg(null);
            });
          }}
          onRemoveBot={(botId) => {
            socketRef.current.emit('room:removeBot', { botId });
          }}
          onStartMatch={() => {
            socketRef.current.emit('room:start', (res) => {
              if (!res?.ok && res?.error) setErrorMsg(res.error);
              else setErrorMsg(null);
            });
          }}
          onLeave={handleLeaveToMenu}
        />
      )}

      {/* Active Gameplay Low-Occlusion Perimeter HUD */}
      {screen === 'playing' && (
        <GameplayHud
          hud={hud}
          isOnline={isOnline}
          roomCode={room?.roomCode ?? null}
          pingMs={pingMs}
          soundEnabled={settings.soundEnabled}
          onToggleSound={handleToggleSound}
          onPauseToggle={handlePauseToggle}
          onLeave={handleLeaveToMenu}
          onTriggerPowerUp={() => sceneRef.current?.triggerPowerUpAction()}
          onJoystickChange={(x, y) => sceneRef.current?.setTouchVector(x, y)}
        />
      )}

      {/* Match Results & Rematch Modal */}
      {screen === 'results' && matchResult && (
        <ResultsModal
          result={matchResult}
          localPlayerId={localPlayerId}
          isOnline={isOnline}
          rematchReadyCount={rematchReadyCount}
          humanCount={onlineHumans.length}
          myWantsRematch={Boolean(myRoomPlayer?.wantsRematch)}
          onRematch={handleRematch}
          onExit={handleLeaveToMenu}
        />
      )}

      {/* Join Room Modal */}
      {joinOpen && (
        <JoinRoomModal
          errorMsg={errorMsg}
          onJoinCode={handleJoinRoom}
          onClose={() => {
            setJoinOpen(false);
            setErrorMsg(null);
          }}
        />
      )}

      {/* Live Public Matchmaking Overlay */}
      {queueStatus.inQueue && (
        <MatchmakingOverlay
          queueSize={queueStatus.queueSize}
          minPlayers={queueStatus.minPlayers}
          countdownSec={queueStatus.countdownSec}
          onCancel={handleCancelQueue}
        />
      )}

      {/* Settings & Power-Ups Guide Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          botCount={practiceBotCount}
          onChange={setSettings}
          onBotCountChange={setPracticeBotCount}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Player Hub: Account, Leaderboard, Daily Challenges, Achievements & History */}
      {accountOpen && (
        <AccountModal
          initialTab={accountTab}
          account={account}
          unlockedAchievements={unlockedAchievements}
          dailyChallenges={dailyChallenges}
          recentMatches={recentMatches}
          authBusy={authBusy}
          authError={authError}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onRefreshAccount={() => void refreshAccount()}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </main>
  );
}
