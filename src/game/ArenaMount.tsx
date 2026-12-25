import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { ColorClashScene, type SceneCallbacks } from './ColorClashScene.ts';

interface ArenaMountProps {
  callbacks: SceneCallbacks;
  onReady: (scene: ColorClashScene) => void;
}

/**
 * Isolated Phaser 3 canvas mount.
 * Ensures React HUD state updates NEVER re-render or interrupt the 60fps simulation loop.
 */
export function ArenaMount({ callbacks, onReady }: ArenaMountProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ColorClashScene | null>(null);
  const callbacksRef = useRef(callbacks);
  const onReadyRef = useRef(onReady);

  callbacksRef.current = callbacks;
  onReadyRef.current = onReady;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new ColorClashScene({
      onHudUpdate: (hud) => callbacksRef.current.onHudUpdate(hud),
      onMatchFinished: (result, localId) => callbacksRef.current.onMatchFinished(result, localId),
      onSendInput: (input) => callbacksRef.current.onSendInput?.(input),
      onPauseToggle: () => callbacksRef.current.onPauseToggle?.(),
    });
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: el,
      backgroundColor: '#0F172A',
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: el.clientWidth || window.innerWidth,
        height: el.clientHeight || window.innerHeight,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        pixelArt: false,
        powerPreference: 'high-performance',
      },
      scene: [scene],
    });

    // Notify parent once Phaser finishes creating the scene
    const checkReady = window.setInterval(() => {
      if (scene.sys && scene.sys.isActive()) {
        window.clearInterval(checkReady);
        onReadyRef.current(scene);
      }
    }, 30);

    return () => {
      window.clearInterval(checkReady);
      sceneRef.current = null;
      game.destroy(true);
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateCallbacks(callbacks);
  }, [callbacks]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#0F172A]"
      aria-label="Color Clash game arena"
    />
  );
}
