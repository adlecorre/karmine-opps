import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';

/** Un poisson du banc : position, vitesse, taille, distance (0 près, 1 loin)
 * et phase du battement de queue */
interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  z: number;
  phase: number;
}

const MIN_SPEED = 0.9;
const MAX_SPEED = 2.4;
/** Rayon de voisinage, distance minimale entre deux poissons, peur du curseur */
const SIGHT = 90;
const SPACE = 38;
const FEAR = 120;

/**
 * Banc de poissons de la surface, simulé (boids) : chacun reste près des
 * autres, les évite, s'aligne sur eux et fuit le curseur. Le banc suit
 * en plus un point qui dérive lentement, pour parcourir le niveau.
 * Le calcul ne tourne que quand le niveau est à l'écran ; sous
 * prefers-reduced-motion, une seule image, figée.
 */
@Component({
  selector: 'app-fish-school',
  template: '<canvas #canvas></canvas>',
  styles: `
    :host,
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class FishSchoolComponent {
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const stop = this.start(this.canvas().nativeElement);
      destroyRef.onDestroy(stop);
    });
  }

  /** Lance la simulation ; renvoie la fonction qui l'arrête */
  private start(canvas: HTMLCanvasElement): () => void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let fish: Fish[] = [];
    let frame = 0;
    let last = 0;
    let visible = false;
    let clock = 0;
    const pointer = { x: -1e4, y: -1e4 };

    const resize = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!fish.length) fish = this.spawn(width, height);
      if (still) {
        for (let i = 0; i < 240; i++) step(1);
        draw();
      }
    };

    const step = (dt: number) => {
      clock += dt;
      // Point que le banc suit, qui se promène dans la moitié haute
      const goalX = width * (0.5 + 0.38 * Math.sin(clock * 0.0021));
      const goalY = height * (0.32 + 0.14 * Math.sin(clock * 0.0037 + 1));
      for (const f of fish) {
        let cx = 0;
        let cy = 0;
        let ax = 0;
        let ay = 0;
        let sx = 0;
        let sy = 0;
        let n = 0;
        for (const o of fish) {
          if (o === f) continue;
          const dx = o.x - f.x;
          const dy = o.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d > SIGHT) continue;
          n++;
          cx += o.x;
          cy += o.y;
          ax += o.vx;
          ay += o.vy;
          if (d < SPACE && d > 0) {
            sx -= (dx / d) * (SPACE - d);
            sy -= (dy / d) * (SPACE - d);
          }
        }
        if (n) {
          f.vx += (cx / n - f.x) * 0.001 + (ax / n - f.vx) * 0.045;
          f.vy += (cy / n - f.y) * 0.001 + (ay / n - f.vy) * 0.045;
        }
        f.vx += sx * 0.045 + (goalX - f.x) * 0.00012;
        f.vy += sy * 0.045 + (goalY - f.y) * 0.00012;
        // Fuite devant le curseur
        const px = f.x - pointer.x;
        const py = f.y - pointer.y;
        const pd = Math.hypot(px, py);
        if (pd < FEAR && pd > 0) {
          const k = ((FEAR - pd) / FEAR) * 0.6;
          f.vx += (px / pd) * k;
          f.vy += (py / pd) * k;
        }
        // Bords : demi-tour en douceur
        const margin = 60;
        if (f.x < margin) f.vx += 0.06;
        if (f.x > width - margin) f.vx -= 0.06;
        if (f.y < height * 0.1) f.vy += 0.05;
        if (f.y > height * 0.8) f.vy -= 0.05;
        const speed = Math.hypot(f.vx, f.vy) || 1;
        const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
        f.vx = (f.vx / speed) * clamped;
        f.vy = (f.vy / speed) * clamped;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        // La queue bat plus vite quand le poisson accélère
        f.phase += (0.18 + clamped * 0.1) * dt;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const f of fish) drawFish(ctx, f);
    };

    const loop = (now: number) => {
      const dt = Math.min(3, (now - (last || now)) / 16.7);
      last = now;
      const rect = canvas.getBoundingClientRect();
      pointer.x = pointerClient.x - rect.left;
      pointer.y = pointerClient.y - rect.top;
      step(dt);
      draw();
      frame = requestAnimationFrame(loop);
    };

    const play = () => {
      if (still || frame || !visible) return;
      last = 0;
      frame = requestAnimationFrame(loop);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const pointerClient = { x: -1e4, y: -1e4 };
    const onPointer = (e: PointerEvent) => {
      pointerClient.x = e.clientX;
      pointerClient.y = e.clientY;
    };
    addEventListener('pointermove', onPointer, { passive: true });

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) play();
      else pause();
    });
    sight.observe(canvas);

    return () => {
      pause();
      sizes.disconnect();
      sight.disconnect();
      removeEventListener('pointermove', onPointer);
    };
  }

  /** Banc de départ, regroupé, nombre selon la surface disponible ; les plus
   * lointains sont dessinés en premier */
  private spawn(width: number, height: number): Fish[] {
    const count = Math.round(
      Math.min(30, Math.max(12, (width * height) / 32000)),
    );
    return Array.from({ length: count }, () => {
      const a = Math.random() * Math.PI * 2;
      return {
        x: width * 0.3 + Math.cos(a) * 120 * Math.random(),
        y: height * 0.35 + Math.sin(a) * 50 * Math.random(),
        vx: 1.4 + Math.random() * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        size: 0.75 + Math.random() * 0.45,
        z: Math.random(),
        phase: Math.random() * Math.PI * 2,
      };
    }).sort((a, b) => b.z - a.z);
  }
}

/** Poisson vu de profil, tête vers sa direction : corps fuselé, queue
 * fourchue qui bat, nageoire dorsale ; plus petit et pâle s'il est loin */
function drawFish(ctx: CanvasRenderingContext2D, f: Fish): void {
  const s = f.size * (1 - f.z * 0.45);
  const swing = Math.sin(f.phase);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(Math.atan2(f.vy, f.vx));
  ctx.scale(s, s);
  ctx.globalAlpha = 0.75 - f.z * 0.45;
  ctx.fillStyle = 'rgb(10 52 78)';
  // Le corps se plie un peu avec la queue
  const bend = swing * 2.2;
  ctx.beginPath();
  ctx.moveTo(-16, bend);
  ctx.bezierCurveTo(-8, -9 + bend * 0.5, 12, -12, 27, -6);
  ctx.bezierCurveTo(32, -4, 35, -2, 36, 0);
  ctx.bezierCurveTo(35, 2, 32, 4, 27, 6);
  ctx.bezierCurveTo(12, 12, -8, 9 + bend * 0.5, -16, bend);
  // Queue, articulée à l'arrière du corps
  const tail = swing * 0.45;
  const tx = -14;
  const ty = bend;
  const c = Math.cos(tail);
  const sn = Math.sin(tail);
  const at = (x: number, y: number): [number, number] => [
    tx + x * c - y * sn,
    ty + x * sn + y * c,
  ];
  ctx.moveTo(...at(0, 0));
  ctx.lineTo(...at(-13, -10));
  ctx.quadraticCurveTo(...at(-8, 0), ...at(-13, 10));
  ctx.closePath();
  // Nageoire dorsale
  ctx.moveTo(2, -9);
  ctx.lineTo(9, -16);
  ctx.lineTo(15, -10);
  ctx.closePath();
  ctx.fill();
  if (f.z < 0.5) {
    ctx.fillStyle = 'rgb(169 224 239 / 70%)';
    ctx.beginPath();
    ctx.arc(28, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
