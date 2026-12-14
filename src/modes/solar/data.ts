export type PlanetId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

export interface PlanetData {
  id: PlanetId;
  name: string; // Vietnamese
  symbol: string;
  /** Scene orbit radius (compressed, not to scale). */
  orbit: number;
  /** Scene radius (exaggerated). */
  radius: number;
  /** Seconds per scene orbit (relative speeds kept: inner fast, outer slow). */
  orbitSec: number;
  /** Seconds per scene spin (visual only). */
  spinSec: number;
  tiltDeg: number;
  texture: string;
  atmosphere?: string; // rim colour
  // real facts for the HUD
  aAU: string;
  period: string;
  rotation: string;
  diameterKm: string;
  gravity: string;
  moons: number;
}

export const PLANETS: PlanetData[] = [
  { id: 'mercury', name: 'Sao Thủy', symbol: '☿', orbit: 2.3, radius: 0.208, orbitSec: 14, spinSec: 40, tiltDeg: 0.03, texture: 'mercury.webp',
    aAU: '0.39', period: '87.97 d', rotation: '58.65 d', diameterKm: '4,879', gravity: '3.7', moons: 0 },
  { id: 'venus', name: 'Sao Kim', symbol: '♀', orbit: 3.1, radius: 0.336, orbitSec: 22, spinSec: -60, tiltDeg: 177.4, texture: 'venus_atmosphere.webp', atmosphere: '#ffd9a0',
    aAU: '0.72', period: '224.70 d', rotation: '243.0 d', diameterKm: '12,104', gravity: '8.87', moons: 0 },
  { id: 'earth', name: 'Trái Đất', symbol: '⊕', orbit: 4.0, radius: 0.352, orbitSec: 30, spinSec: 12, tiltDeg: 23.4, texture: 'earth_day.webp', atmosphere: '#7fb8ff',
    aAU: '1.00', period: '365.26 d', rotation: '23.93 h', diameterKm: '12,742', gravity: '9.81', moons: 1 },
  { id: 'mars', name: 'Sao Hỏa', symbol: '♂', orbit: 4.9, radius: 0.256, orbitSec: 42, spinSec: 13, tiltDeg: 25.2, texture: 'mars.webp', atmosphere: '#ffb08a',
    aAU: '1.52', period: '686.98 d', rotation: '24.62 h', diameterKm: '6,779', gravity: '3.71', moons: 2 },
  { id: 'jupiter', name: 'Sao Mộc', symbol: '♃', orbit: 7.2, radius: 0.88, orbitSec: 80, spinSec: 8, tiltDeg: 3.1, texture: 'jupiter.webp',
    aAU: '5.20', period: '11.86 yr', rotation: '9.93 h', diameterKm: '139,820', gravity: '24.79', moons: 95 },
  { id: 'saturn', name: 'Sao Thổ', symbol: '♄', orbit: 8.9, radius: 0.736, orbitSec: 110, spinSec: 9, tiltDeg: 26.7, texture: 'saturn.webp',
    aAU: '9.54', period: '29.46 yr', rotation: '10.66 h', diameterKm: '116,460', gravity: '10.44', moons: 274 },
  { id: 'uranus', name: 'Sao Thiên Vương', symbol: '⛢', orbit: 10.4, radius: 0.512, orbitSec: 150, spinSec: -11, tiltDeg: 97.8, texture: 'uranus.webp', atmosphere: '#b8f0f0',
    aAU: '19.19', period: '84.01 yr', rotation: '17.24 h', diameterKm: '50,724', gravity: '8.69', moons: 28 },
  { id: 'neptune', name: 'Sao Hải Vương', symbol: '♆', orbit: 11.7, radius: 0.496, orbitSec: 190, spinSec: 10, tiltDeg: 28.3, texture: 'neptune.webp', atmosphere: '#7da2ff',
    aAU: '30.07', period: '164.8 yr', rotation: '16.11 h', diameterKm: '49,244', gravity: '11.15', moons: 16 },
];

export const SUN_RADIUS = 1.1;
export const BELT = { inner: 5.5, outer: 6.4 };

/** Position on the (flat, XZ) orbit at time t seconds, with a per-planet phase. */
export function orbitPosition(p: PlanetData, tSec: number, phase: number): { x: number; z: number } {
  const a = phase + (tSec / p.orbitSec) * Math.PI * 2;
  return { x: Math.cos(a) * p.orbit, z: -Math.sin(a) * p.orbit };
}
