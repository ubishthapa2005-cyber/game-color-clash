import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG, buildObstacleSet } from '../src/shared/constants.ts';
import { ColorClashSimulation, createPlayerState } from '../src/shared/simulation.ts';
import { normalizeMoveVector, roomCodeSchema } from '../src/shared/validation.ts';

describe('Color Clash shared simulation', () => {
  it('initializes a 30x30 arena with obstacles excluded from paintable tiles', () => {
    const obstacles = buildObstacleSet('classic_arena', 30, 30);
    const sim = new ColorClashSimulation(DEFAULT_GAME_CONFIG);
    expect(sim.tiles.length).toBe(900);
    expect(sim.totalPaintableTiles).toBe(900 - obstacles.size);
    for (const idx of obstacles) {
      expect(sim.tiles[idx]).toBe(-1);
    }
  });

  it('paints tiles on movement and prevents painting obstacles', () => {
    const sim = new ColorClashSimulation(
      { ...DEFAULT_GAME_CONFIG, durationSec: 60 },
      { mode: 'practice', rng: () => 0.5 }
    );
    const p1 = createPlayerState({
      id: 'p1',
      slotIndex: 0,
      name: 'Alice',
      characterId: 'coral',
    });
    sim.setPlayers([p1]);
    sim.startPlayingImmediately(1000);

    const initialOwned = p1.tilesOwned;
    expect(initialOwned).toBeGreaterThan(0);

    sim.setPlayerInput('p1', { seq: 1, moveX: 1, moveY: 0 });
    for (let i = 0; i < 15; i++) {
      sim.step(0.05, 1000 + i * 50);
    }
    expect(p1.tilesOwned).toBeGreaterThan(initialOwned);

    // Attempt to paint an obstacle cell directly
    const obstacleIndex = sim.tiles.findIndex((t) => t === -1);
    const col = obstacleIndex % 30;
    const row = Math.floor(obstacleIndex / 30);
    expect(sim.paintTile(col, row, 1, p1, 2000, false)).toBe(false);
    expect(sim.tiles[obstacleIndex]).toBe(-1);
  });

  it('protects newly painted tiles while Paint Shield is active', () => {
    const sim = new ColorClashSimulation(DEFAULT_GAME_CONFIG);
    const p1 = createPlayerState({ id: 'p1', slotIndex: 0, name: 'A', characterId: 'coral' });
    const p2 = createPlayerState({ id: 'p2', slotIndex: 1, name: 'B', characterId: 'sky' });
    sim.setPlayers([p1, p2]);
    sim.startPlayingImmediately(1000);

    expect(sim.paintTile(10, 10, 1, p1, 1000, true)).toBe(true);
    // Rival cannot steal before protection expires
    expect(sim.paintTile(10, 10, 2, p2, 1500, false)).toBe(false);
    expect(sim.tiles[10 * 30 + 10]).toBe(1);
    // Rival can steal after shield expires
    expect(sim.paintTile(10, 10, 2, p2, 6000, false)).toBe(true);
    expect(sim.tiles[10 * 30 + 10]).toBe(2);
  });

  it('detonates Paint Bomb and captures multiple tiles in radius', () => {
    const sim = new ColorClashSimulation(DEFAULT_GAME_CONFIG);
    const p1 = createPlayerState({ id: 'p1', slotIndex: 0, name: 'A', characterId: 'coral' });
    sim.setPlayers([p1]);
    sim.startPlayingImmediately(1000);
    p1.x = 12.5;
    p1.y = 12.5;
    p1.heldPowerUp = 'bomb';
    const before = p1.tilesCaptured;

    sim.activatePowerUp(p1, 2000);
    expect(p1.heldPowerUp).toBeNull();
    expect(p1.powerUpsUsed).toBe(1);
    expect(p1.tilesCaptured - before).toBeGreaterThanOrEqual(10);
  });

  it('ends the match and determines the winner when the timer reaches 0', () => {
    const sim = new ColorClashSimulation({ ...DEFAULT_GAME_CONFIG, durationSec: 1 });
    const p1 = createPlayerState({ id: 'p1', slotIndex: 0, name: 'A', characterId: 'coral' });
    const p2 = createPlayerState({ id: 'p2', slotIndex: 1, name: 'B', characterId: 'sky' });
    sim.setPlayers([p1, p2]);
    sim.startPlayingImmediately(1000);

    // Give p1 extra tiles
    sim.paintTile(10, 10, 1, p1, 1000, false);
    sim.paintTile(11, 10, 1, p1, 1000, false);
    sim.paintTile(12, 10, 1, p1, 1000, false);

    let finished = false;
    for (let i = 0; i < 25; i++) {
      const res = sim.step(0.05, 1000 + i * 50);
      if (res.finishedNow) {
        finished = true;
        break;
      }
    }
    expect(finished).toBe(true);
    const result = sim.getLastResult();
    expect(result).not.toBeNull();
    expect(result?.winnerId).toBe('p1');
    expect(result?.isDraw).toBe(false);
    expect(result?.entries[0].rank).toBe(1);
  });
});

describe('validation helpers', () => {
  it('validates room codes and normalizes diagonal movement vectors', () => {
    expect(roomCodeSchema.parse('ab12cd')).toBe('AB12CD');
    expect(() => roomCodeSchema.parse('!!')).toThrow();

    const diag = normalizeMoveVector(1, 1);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);
  });
});
