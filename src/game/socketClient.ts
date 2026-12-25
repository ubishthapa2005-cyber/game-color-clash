import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/types.ts';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let singletonSocket: GameSocket | null = null;

/**
 * Creates or returns the shared typed Socket.IO client connected to the same origin.
 */
export function getGameSocket(): GameSocket {
  if (!singletonSocket) {
    singletonSocket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
  }
  return singletonSocket;
}
