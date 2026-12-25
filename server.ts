import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_GAME_CONFIG,
  MAP_PRESETS,
  POWERUP_CONFIGS,
} from './src/shared/constants.ts';
import type { ClientToServerEvents, ServerToClientEvents } from './src/shared/types.ts';
import {
  createRoomSchema,
  firebaseSyncSchema,
  guestAuthSchema,
  joinRoomSchema,
  matchmakingJoinSchema,
  playerInputSchema,
  profileUpdateSchema,
  reconnectRoomSchema,
  recordPracticeSchema,
  removeBotSchema,
  selectCharacterSchema,
  updateConfigSchema,
} from './src/shared/validation.ts';
import {
  findPlayerByFirebaseUid,
  findPlayerByGuestToken,
  getGlobalLeaderboard,
  getOrCreateFirebasePlayer,
  getOrCreateGuestPlayer,
  getPlayerDetails,
  recordFinishedMatch,
  updatePlayerIdentity,
} from './src/db/repository.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { RoomManager } from './server/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
// The bundled server only ever runs as a production build, even if NODE_ENV is unset.
const isProduction =
  process.env.NODE_ENV === 'production' || path.basename(__dirname) === 'dist-server';

// Events whose only argument is the optional acknowledgement callback
const ACK_ONLY_EVENTS = new Set([
  'room:leave',
  'room:addBot',
  'room:start',
  'room:rematch',
  'matchmaking:leave',
]);

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Lightweight security headers (avoid X-Frame-Options so preview iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Real-time Socket.IO server attached to the same HTTP server on port 3000
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
    cors: {
      origin: true,
      credentials: true,
    },
    pingInterval: 10_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 1e5,
  });

  const roomManager = new RoomManager(io);

  // Resolve verified database player identity for a Socket.IO request
  async function resolveSocketPlayerIdentity(tokens: {
    firebaseIdToken?: string;
    guestToken?: string;
  }): Promise<{ dbPlayerId: number; rating: number } | null> {
    if (tokens.firebaseIdToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(tokens.firebaseIdToken);
        const found = await findPlayerByFirebaseUid(decoded.uid);
        if (found) return { dbPlayerId: found.id, rating: found.rating };
      } catch {
        // invalid token — treat as unauthenticated socket
      }
    }
    if (tokens.guestToken) {
      const found = await findPlayerByGuestToken(tokens.guestToken);
      if (found) return { dbPlayerId: found.id, rating: found.rating };
    }
    return null;
  }

  // Per-socket simple rate limiting for input & mutations
  io.on('connection', (socket) => {
    let lastInputAt = 0;

    // Drop packets that put a non-function where the ack callback belongs.
    // Without this, calling it throws and takes down the whole server.
    socket.use((packet, next) => {
      const ackIndex = ACK_ONLY_EVENTS.has(String(packet[0])) ? 1 : 2;
      if (packet.length > ackIndex && typeof packet[ackIndex] !== 'function') return;
      next();
    });

    socket.on('room:create', async (rawPayload, ack) => {
      const parsed = createRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request' });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken,
      });
      const res = roomManager.createRoom({
        socket,
        mode: 'private',
        playerName: parsed.data.playerName,
        characterId: parsed.data.characterId,
        durationSec: parsed.data.durationSec,
        mapId: parsed.data.mapId,
        maxPlayers: parsed.data.maxPlayers,
        dbPlayerId: identity?.dbPlayerId ?? null,
      });
      ack?.(res);
    });

    socket.on('room:join', async (rawPayload, ack) => {
      const parsed = joinRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid room code' });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken,
      });
      const res = roomManager.joinRoomByCode({
        socket,
        roomCode: parsed.data.roomCode,
        playerName: parsed.data.playerName,
        characterId: parsed.data.characterId,
        playerToken: parsed.data.playerToken,
        dbPlayerId: identity?.dbPlayerId ?? null,
      });
      ack?.(res);
    });

    socket.on('room:reconnect', (rawPayload, ack) => {
      const parsed = reconnectRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid reconnect token' });
      }
      const res = roomManager.reconnectByToken({
        socket,
        ...parsed.data,
      });
      ack?.(res);
    });

    socket.on('room:leave', (ack) => {
      roomManager.leaveCurrentRoom(socket);
      ack?.({ ok: true });
    });

    socket.on('room:updateConfig', (rawPayload, ack) => {
      const parsed = updateConfigSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid match settings' });
      }
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.updateConfig(socket.id, parsed.data));
    });

    socket.on('room:selectCharacter', (rawPayload, ack) => {
      const parsed = selectCharacterSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid character selection' });
      }
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.selectCharacter(socket.id, parsed.data.characterId));
    });

    socket.on('room:addBot', (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.addBot(socket.id));
    });

    socket.on('room:removeBot', (rawPayload, ack) => {
      const parsed = removeBotSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid bot id' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.removeBot(socket.id, parsed.data.botId));
    });

    socket.on('room:start', (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.startMatch(socket.id));
    });

    socket.on('room:rematch', (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Not in a room' });
      ack?.(room.requestRematch(socket.id));
    });

    socket.on('matchmaking:join', async (rawPayload, ack) => {
      const parsed = matchmakingJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid profile' });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken,
      });
      const res = roomManager.joinQueue(socket, parsed.data.playerName, parsed.data.characterId, {
        dbPlayerId: identity?.dbPlayerId ?? null,
        rating: identity?.rating ?? 1000,
      });
      ack?.(res);
    });

    socket.on('matchmaking:leave', (ack) => {
      roomManager.leaveQueue(socket.id);
      ack?.({ ok: true });
    });

    socket.on('game:input', (rawPayload) => {
      const now = Date.now();
      // Cap client input rate at ~60Hz, while still allowing power-up tap events through
      const isAction = Boolean(
        rawPayload && typeof rawPayload === 'object' && 'usePowerUp' in rawPayload && rawPayload.usePowerUp
      );
      if (!isAction && now - lastInputAt < 14) return;
      lastInputAt = now;

      const parsed = playerInputSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return;
      room.handleInput(socket.id, parsed.data);
    });

    socket.on('net:ping', (clientSentAt, ack) => {
      if (typeof clientSentAt === 'number' && typeof ack === 'function') {
        ack(clientSentAt, Date.now());
      }
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });

  // REST APIs
  app.get('/api/health', (_req, res) => {
    const stats = roomManager.getStats();
    res.json({
      ok: true,
      service: 'color-clash-server',
      activeRooms: stats.activeRooms,
      activePlayers: stats.activePlayers,
      queueSize: stats.queueSize,
      persistence: 'postgresql',
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      gameConfig: DEFAULT_GAME_CONFIG,
      maps: MAP_PRESETS,
      powerUps: POWERUP_CONFIGS,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      rooms: roomManager.listPublicRooms(),
      stats: {
        activeRooms: roomManager.getStats().activeRooms,
        activePlayers: roomManager.getStats().activePlayers,
        queueSize: roomManager.getStats().queueSize,
      },
    });
  });

  app.get('/api/matches', (_req, res) => {
    const stats = roomManager.getStats();
    res.json({ matches: stats.recentMatches });
  });

  // Account & Progression APIs (PostgreSQL + Drizzle ORM + Firebase Auth / Guest Identity)
  app.post('/api/account/guest', async (req, res) => {
    const parsed = guestAuthSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' });
      return;
    }
    try {
      const { player, guestToken, created } = await getOrCreateGuestPlayer(parsed.data);
      const details = await getPlayerDetails(player.id);
      res.json({ ...details, guestToken, created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load guest profile';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/account/sync', requireAuth, async (req: AuthRequest, res) => {
    const parsed = firebaseSyncSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sync payload' });
      return;
    }
    try {
      const player = await getOrCreateFirebasePlayer({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: typeof req.user!.name === 'string' ? req.user!.name : undefined,
        characterId: parsed.data.characterId,
        guestTokenToUpgrade: parsed.data.guestTokenToUpgrade,
      });
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sync account';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/account/me', optionalAuth, async (req: AuthRequest, res) => {
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(404).json({ error: 'No player profile found' });
        return;
      }
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load account';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/account/profile', optionalAuth, async (req: AuthRequest, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
      return;
    }
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(401).json({ error: 'Sign in or initialize a guest profile first' });
        return;
      }
      await updatePlayerIdentity({
        playerId: player.id,
        displayName: parsed.data.displayName,
        characterId: parsed.data.characterId,
      });
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update profile';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/matches/practice', optionalAuth, async (req: AuthRequest, res) => {
    const parsed = recordPracticeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid match summary' });
      return;
    }
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(401).json({ error: 'Player identity required to record stats' });
        return;
      }

      const data = parsed.data;
      const sorted = [...data.entries].sort((a, b) => a.rank - b.rank);
      const winner = data.isDraw ? null : sorted[0];

      const dbMap = new Map<string, number>();
      dbMap.set(data.localPlayerId, player.id);

      const rewards = await recordFinishedMatch({
        result: {
          matchId: data.matchId,
          roomCode: null,
          mode: 'practice',
          mapId: data.mapId,
          durationSec: data.durationSec,
          totalPaintableTiles: data.totalPaintableTiles,
          finishedAt: new Date().toISOString(),
          winnerId: winner?.playerId ?? null,
          isDraw: data.isDraw,
          entries: sorted.map((e, idx) => ({
            ...e,
            slotIndex: idx,
            color: '#000000',
          })),
          finalTiles: [],
          cols: 30,
          rows: 30,
        },
        dbPlayerIdBySocketPlayerId: dbMap,
      });

      const details = await getPlayerDetails(player.id);
      res.json({
        reward: rewards.get(data.localPlayerId) ?? null,
        ...details,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save match result';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/leaderboard', async (req, res) => {
    try {
      const rawLimit = Number(req.query.limit ?? 25);
      const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(5, Math.floor(rawLimit))) : 25;
      const entries = await getGlobalLeaderboard(limit);
      res.json({ entries });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load leaderboard';
      res.status(500).json({ error: message });
    }
  });

  // Mount Vite middlewares in development or serve built dist/ in production
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '../dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Color Clash] Server listening on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    roomManager.dispose();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Color Clash] Failed to start server:', err);
  process.exit(1);
});
