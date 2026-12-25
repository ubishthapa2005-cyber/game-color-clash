import type Phaser from 'phaser';
import { CHARACTERS, POWERUP_CONFIGS } from '../shared/constants.ts';
import type { CharacterDef, CharacterId, PowerUpType } from '../shared/types.ts';

/**
 * Generates crisp high-DPI 3D-style cartoon character textures and power-up icons
 * directly onto Phaser's TextureManager (no fragile external PNGs, razor-sharp at any zoom).
 */
export function ensureArenaTextures(scene: Phaser.Scene): void {
  CHARACTERS.forEach((ch) => {
    const key = `char_${ch.id}`;
    if (!scene.textures.exists(key)) {
      const canvasTex = scene.textures.createCanvas(key, 96, 96);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        drawCartoonCharacter(ctx, 96, ch);
        canvasTex.refresh();
      }
    }
  });

  (Object.keys(POWERUP_CONFIGS) as PowerUpType[]).forEach((type) => {
    const key = `pu_${type}`;
    if (!scene.textures.exists(key)) {
      const canvasTex = scene.textures.createCanvas(key, 72, 72);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        drawPowerUpBadge(ctx, 72, type);
        canvasTex.refresh();
      }
    }
  });

  if (!scene.textures.exists('particle_dot')) {
    const canvasTex = scene.textures.createCanvas('particle_dot', 24, 24);
    if (canvasTex) {
      const ctx = canvasTex.getContext();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(12, 12, 10, 0, Math.PI * 2);
      ctx.fill();
      canvasTex.refresh();
    }
  }
}

function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  size: number,
  ch: CharacterDef
): void {
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2 + 2;
  const r = 30;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer cartoon ink stroke
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fill();

  // 3D-shaded spherical body gradient
  const grad = ctx.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, r);
  grad.addColorStop(0, ch.lightColor);
  grad.addColorStop(0.55, ch.color);
  grad.addColorStop(1, ch.darkColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Glossy curved specular highlight (3D toy look)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy - 14, 11, 6, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Small cute blush cheeks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx - 14, cy + 6, 5, 3, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 14, cy + 6, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Distinct cartoon accessory so players are recognizable by shape AND color
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0F172A';
  ctx.lineJoin = 'round';

  switch (ch.accessory) {
    case 'crown': {
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 22);
      ctx.lineTo(cx - 16, cy - 37);
      ctx.lineTo(cx - 6, cy - 29);
      ctx.lineTo(cx, cy - 41);
      ctx.lineTo(cx + 6, cy - 29);
      ctx.lineTo(cx + 16, cy - 37);
      ctx.lineTo(cx + 14, cy - 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cap': {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ch.darkColor;
      ctx.beginPath();
      ctx.ellipse(cx + 10, cy - 18, 12, 4.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'visor': {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(cx - 21, cy - 13, 42, 14, 6);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(cx - 17, cy - 10, 34, 6, 3);
      ctx.fill();
      break;
    }
    case 'horns': {
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 18);
      ctx.lineTo(cx - 27, cy - 35);
      ctx.lineTo(cx - 8, cy - 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 18, cy - 18);
      ctx.lineTo(cx + 27, cy - 35);
      ctx.lineTo(cx + 8, cy - 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'headphones': {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 31, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 38, cy - 10, 10, 20, 5);
      ctx.roundRect(cx + 28, cy - 10, 10, 20, 5);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'halo': {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 34, 18, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 34, 18, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'goggles': {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(cx - 10, cy - 22, 9, 0, Math.PI * 2);
      ctx.arc(cx + 10, cy - 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.arc(cx - 10, cy - 22, 5, 0, Math.PI * 2);
      ctx.arc(cx + 10, cy - 22, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bandana': {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(cx - 28, cy - 20, 56, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 25, cy - 16);
      ctx.lineTo(cx + 39, cy - 22);
      ctx.lineTo(cx + 35, cy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
}

function drawPowerUpBadge(
  ctx: CanvasRenderingContext2D,
  size: number,
  type: PowerUpType
): void {
  const cx = size / 2;
  const cy = size / 2;
  const cfg = POWERUP_CONFIGS[type];

  ctx.clearRect(0, 0, size, size);

  // Soft outer rim shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.arc(cx, cy + 4, 27, 0, Math.PI * 2);
  ctx.fill();

  // Crisp dark border circle
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(cx, cy, 27, 0, Math.PI * 2);
  ctx.fill();

  // Colored badge face
  const grad = ctx.createRadialGradient(cx - 6, cy - 8, 3, cx, cy, 23);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.28, cfg.color);
  grad.addColorStop(1, cfg.color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 23, 0, Math.PI * 2);
  ctx.fill();

  // Gloss highlight
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.beginPath();
  ctx.ellipse(cx - 7, cy - 12, 8, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Inner icon
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'bomb') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 7);
    ctx.quadraticCurveTo(cx + 9, cy - 15, cx + 13, cy - 11);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(cx + 13, cy - 11, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'speed') {
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 13);
    ctx.lineTo(cx - 8, cy + 1);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 3, cy + 13);
    ctx.lineTo(cx + 9, cy - 2);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'shield') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx + 11, cy - 8);
    ctx.lineTo(cx + 9, cy + 4);
    ctx.quadraticCurveTo(cx, cy + 14, cx, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 14, cx - 9, cy + 4);
    ctx.lineTo(cx - 11, cy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'magnet') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 9, Math.PI, 0, true);
    ctx.moveTo(cx - 9, cy - 1);
    ctx.lineTo(cx - 9, cy - 11);
    ctx.moveTo(cx + 9, cy - 1);
    ctx.lineTo(cx + 9, cy - 11);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - 12, cy - 12, 6, 4);
    ctx.fillRect(cx + 6, cy - 12, 6, 4);
  }
}

export function getCharacterKey(id: CharacterId): string {
  return `char_${id}`;
}
