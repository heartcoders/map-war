import { n3 } from '../render/noise.ts';
import { canvas, rng } from '../util.ts';

/* ---------- Texturen der Würfelseiten ---------- */

export const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** Augenzahl je Quaderseite (+x, -x, +y, -y, +z, -z) */
export const FV = [1, 6, 2, 5, 3, 4];
export const DSTY: Record<string, string> = { lack: 'Lack und Blattgold', holz: 'Holz', knochen: 'Knochen', feuer: 'Feuer', magie: 'Magie', holo: 'Holo' };
export type Side = 'a' | 'd';

/**
 * Eine Würfelseite: Farbe (c) und bei Holz/Knochen Relief (bc).
 * fi = Seite des Quaders, damit die Maserung als Block durchläuft.
 */
export function drawFace(sty: string, side: Side, fi: number, S = 256) {
  const att = side === 'a', n = FV[fi]!, c = canvas(S, S), g = c.getContext('2d')!, k = S / 128,
    pos = PIPS[n]!.map((q) => [(31 + (q % 3) * 33) * k, (31 + ((q / 3) | 0) * 33) * k] as [number, number]);
  let bc: HTMLCanvasElement | null = null;
  const P3 = (u: number, v: number) => (fi === 0 ? [0.5, -v, -u] : fi === 1 ? [-0.5, -v, u] : fi === 2 ? [u, 0.5, v] : fi === 3 ? [u, -0.5, -v] : fi === 4 ? [u, -v, 0.5] : [-u, -v, -0.5]) as [number, number, number],
    sm = (a: number, b: number, x: number) => {
      x = (x - a) / (b - a);
      x = x < 0 ? 0 : x > 1 ? 1 : x;
      return x * x * (3 - 2 * x);
    };
  if (sty === 'holz' || sty === 'knochen') {
    bc = canvas(S, S);
    const bg = bc.getContext('2d')!, im = g.createImageData(S, S), d = im.data, bi = bg.createImageData(S, S), bd = bi.data, wood = sty === 'holz',
      base = wood ? (att ? [104, 64, 38] : [202, 158, 104]) : att ? [224, 210, 174] : [240, 232, 210], late = att ? [46, 26, 13] : [146, 100, 56],
      cx = att ? 1.15 : -0.95, cz = att ? 0.25 : 0.55, fq = att ? 12 : 8.5, ink = wood ? [20, 11, 5] : att ? [122, 26, 26] : [28, 20, 12], PR = wood ? 11.5 * k : 10 * k;
    for (let y = 0, j = 0; y < S; y++)
      for (let x = 0; x < S; x++, j += 4) {
        const u = x / S - 0.5, v = y / S - 0.5, [X, Y, Z] = P3(u, v);
        let r: number, gg: number, b: number, bump: number;
        if (wood) {
          const rr = Math.hypot(X - cx + 0.03 * Math.sin(Y * 7), Z - cz) + n3(X * 1.5, Y * 0.8, Z * 1.5) * 0.08, t = (rr * fq) % 1, lt = t > 0.55 ? ((t - 0.55) / 0.45) ** 2 : 0,
            fib = n3(X * 70, Y * 3.5, Z * 70), pore = n3(X * 150, Y * 9, Z * 150) > 0.8 ? 1 : 0,
            m = (0.86 + 0.26 * fib) * (1 - 0.28 * pore * (0.3 + lt)) * (0.92 + 0.16 * n3(X * 3, Y * 3, Z * 3));
          r = (base[0]! + (late[0]! - base[0]!) * lt * 0.85) * m;
          gg = (base[1]! + (late[1]! - base[1]!) * lt * 0.85) * m;
          b = (base[2]! + (late[2]! - base[2]!) * lt * 0.85) * m;
          bump = 150 - lt * 46 + fib * 34 - pore * 50;
        } else {
          const mott = n3(X * 3, Y * 3, Z * 3), fib = n3(X * 34, Y * 2.5, Z * 34), pore = n3(X * 95, Y * 95, Z * 95) > 0.84 ? 1 : 0,
            m = (0.9 + 0.14 * mott) * (0.95 + 0.09 * fib) * (1 - 0.2 * pore);
          r = base[0]! * m;
          gg = base[1]! * m;
          b = base[2]! * m;
          bump = 160 + fib * 22 - pore * 70 + mott * 18;
          const e = Math.pow(Math.max(Math.abs(u), Math.abs(v)) * 2, 5) * 0.55;
          r += (186 - r) * e;
          gg += (150 - gg) * e;
          b += (84 - b) * e;
        }
        const ed = 1 - 0.3 * Math.pow(Math.max(Math.abs(u), Math.abs(v)) * 2, 7);
        r *= ed;
        gg *= ed;
        b *= ed;
        for (const [px, py] of pos) {
          const dd = Math.hypot(x - px, y - py);
          if (dd > PR + 9 * k) continue;
          if (wood) {
            const q = 1 - sm(PR - 2 * k, PR + 1 * k, dd), sc = (1 - sm(PR, PR + 9 * k, dd)) * 0.45;
            r *= 1 - sc;
            gg *= 1 - sc;
            b *= 1 - sc;
            r += (ink[0]! - r) * q;
            gg += (ink[1]! - gg) * q;
            b += (ink[2]! - b) * q;
            bump += (22 + (dd / PR) * 40 - bump) * q;
          } else {
            const ring = 1 - sm(1.4 * k, 2.6 * k, Math.abs(dd - 9.2 * k)) + (1 - sm(2.6 * k, 3.8 * k, dd)), q = ring > 1 ? 1 : ring;
            r += (ink[0]! - r) * q;
            gg += (ink[1]! - gg) * q;
            b += (ink[2]! - b) * q;
            bump += (30 - bump) * q;
          }
        }
        d[j] = r;
        d[j + 1] = gg;
        d[j + 2] = b;
        d[j + 3] = 255;
        bd[j] = bd[j + 1] = bd[j + 2] = bump < 0 ? 0 : bump;
        bd[j + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    bg.putImageData(bi, 0, 0);
    if (!wood) {
      const R = rng(fi * 13 + (att ? 3 : 9));
      for (let q = 0; q < 3; q++) {
        let x = R() * S, y = R() * S;
        g.strokeStyle = 'rgba(74,54,28,.5)';
        g.lineWidth = 0.9 * k;
        g.beginPath();
        g.moveTo(x, y);
        for (let i = 0; i < 9; i++) {
          x += (R() * 14 - 7) * k;
          y += (4 + R() * 8) * k;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  } else if (sty === 'feuer' || sty === 'magie') {
    const fire = sty === 'feuer';
    g.clearRect(0, 0, S, S);
    g.fillStyle = fire ? 'rgba(26,14,8,.3)' : att ? 'rgba(40,18,84,.3)' : 'rgba(8,52,62,.3)';
    g.fillRect(0, 0, S, S);
    const fr = g.createLinearGradient(0, 0, S, S);
    fr.addColorStop(0, 'rgba(255,255,255,.55)');
    fr.addColorStop(0.5, 'rgba(255,255,255,.08)');
    fr.addColorStop(1, 'rgba(255,255,255,.4)');
    g.strokeStyle = fr;
    g.lineWidth = 10 * k;
    g.strokeRect(0, 0, S, S);
    for (const [x, y] of pos) {
      if (fire) {
        g.fillStyle = 'rgba(12,7,4,.96)';
        g.beginPath();
        g.arc(x, y, 11.5 * k, 0, 7);
        g.fill();
        g.strokeStyle = att ? '#ffcf7a' : '#bfe4ff';
        g.lineWidth = 2.2 * k;
        g.stroke();
      } else {
        g.fillStyle = 'rgba(6,4,18,.6)';
        g.beginPath();
        g.arc(x, y, 13 * k, 0, 7);
        g.fill();
        g.fillStyle = att ? '#f6e6ff' : '#e2fffa';
        g.beginPath();
        for (let q = 0; q < 8; q++) {
          const a2 = (q * Math.PI) / 4, r = (q % 2 ? 4.2 : 13.5) * k;
          g.lineTo(x + Math.cos(a2) * r, y + Math.sin(a2) * r);
        }
        g.closePath();
        g.fill();
      }
    }
  } else {
    const L = sty === 'holo' ? (att ? ['#0b6f86', '#eaffff'] : ['#8a2a5e', '#ffe6f3']) : att ? ['#8f1a20', '#e9c46a'] : ['#ece3cb', '#1d140c'];
    g.fillStyle = L[0]!;
    g.fillRect(0, 0, S, S);
    const R = rng(fi + 5);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.05})`;
      g.fillRect(R() * S, R() * S, 3 * k, 3 * k);
    }
    for (const [x, y] of pos) {
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.beginPath();
      g.arc(x + k, y + 2 * k, 12.2 * k, 0, 7);
      g.fill();
      const gr = g.createRadialGradient(x - 3 * k, y - 4 * k, k, x, y, 11.5 * k);
      gr.addColorStop(0, sty === 'lack' && att ? '#fff3c4' : L[1]!);
      gr.addColorStop(1, sty === 'lack' && att ? '#b8892e' : L[1]!);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, 11 * k, 0, 7);
      g.fill();
    }
  }
  return { c, bc };
}
