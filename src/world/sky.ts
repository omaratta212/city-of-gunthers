/**
 * Sky and day/night. A gradient dome with a sun, a moon and stars; ONE
 * shadow-casting light that is the sun by day and the moon by night; a
 * hemisphere fill; fog that always matches the horizon.
 *
 * The day is 720 s of daylight clock, but the night runs at three times the
 * speed: eight minutes round, five of them light. It starts mid-morning (0.45).
 * Sun rises at 0.27, sets at 0.77; the moon is always where the sun is not.
 */
import * as THREE from 'three';

const SUNRISE = 0.27;
const DAYLEN = 0.5;
export const DAY_SECONDS = 720;
/** the night passes this many times faster than the day: nobody wants to wait it out */
const NIGHT_RUSH = 2;
export const START_TOD = 0.45;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const col = (r: number, g: number, b: number): THREE.Color => new THREE.Color().setRGB(r, g, b);

const PAL = {
  dayZenith: col(0.16, 0.42, 0.92),
  dayHorizon: col(0.72, 0.85, 1.0),
  goldZenith: col(0.22, 0.36, 0.8),
  goldHorizon: col(1.0, 0.56, 0.26),
  pink: col(0.9, 0.34, 0.36),
  nightZenith: col(0.012, 0.02, 0.06),
  nightHorizon: col(0.05, 0.065, 0.13),
  dayHemiSky: col(0.55, 0.74, 1.0),
  goldHemiSky: col(1.0, 0.74, 0.52),
  nightHemiSky: col(0.3, 0.38, 0.66),
  dayHemiGround: col(0.62, 0.47, 0.34),
  nightHemiGround: col(0.16, 0.16, 0.21),
  sunLow: col(1.0, 0.5, 0.18),
  sunHigh: col(1.0, 0.95, 0.86),
  moon: col(0.45, 0.58, 1.0),
};

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunCol;
uniform float uNight;
uniform float uMoon;
uniform float uTime;
varying vec3 vDir;

float hash13(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 sky = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 1.0, h), 0.55));
  sky = mix(uGround, sky, smoothstep(-0.12, 0.0, h));
  float sd = max(dot(d, uSunDir), 0.0);
  sky += uSunCol * pow(sd, 8.0) * 0.22;                      // warm haze around the sun
  sky += uSunCol * pow(sd, 180.0) * 0.55;                    // halo
  sky += uSunCol * smoothstep(0.99935, 0.99965, sd) * 1.2;   // disc
  vec3 moonCol = vec3(0.86, 0.9, 1.0);
  float md = max(dot(d, uMoonDir), 0.0);
  sky += moonCol * smoothstep(0.9995, 0.99975, md) * uMoon;
  // bite a crescent out of it
  float md2 = max(dot(d, normalize(uMoonDir + vec3(0.014, 0.004, 0.0))), 0.0);
  sky -= moonCol * smoothstep(0.9995, 0.99975, md2) * uMoon * 0.72;
  // stars
  vec3 sp = floor(d * 140.0);
  float rnd = hash13(sp);
  vec3 fp = fract(d * 140.0) - 0.5;
  float star = smoothstep(0.42, 0.0, length(fp)) * step(0.982, rnd);
  star *= 0.6 + 0.4 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 40.0);
  sky += vec3(star) * uNight * smoothstep(0.02, 0.25, h);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
  readonly dome: THREE.Mesh;
  readonly fog = new THREE.Fog(0x000000, 150, 600);
  /** 0 by day, 1 at night — everything that lights up reads this. */
  night = 0;
  tod = START_TOD;

  private readonly sunDir = new THREE.Vector3();
  private readonly moonDir = new THREE.Vector3();
  private readonly u: Record<string, THREE.IUniform> = {
    uSunDir: { value: this.sunDir },
    uMoonDir: { value: this.moonDir },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() },
    uNight: { value: 0 },
    uMoon: { value: 0 },
    uTime: { value: 0 },
  };

  constructor(group: THREE.Group, centre: THREE.Vector3) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    // Wide enough that the 55 m statue still casts onto the plaza at dawn.
    cam.left = -85;
    cam.right = 85;
    cam.top = 90;
    cam.bottom = -90;
    cam.near = 20;
    cam.far = 460;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.25;
    this.sun.target.position.copy(centre);
    this.sun.position.copy(centre);
    group.add(this.sun, this.sun.target, this.hemi);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(600, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.dome.name = 'sky';
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    group.add(this.dome);
    this.apply();
  }

  /** Advances the clock by `dt` seconds and re-lights everything. */
  update(dt: number): void {
    this.tod = (this.tod + (dt * (1 + NIGHT_RUSH * this.night)) / DAY_SECONDS) % 1;
    this.u.uTime.value += dt;
    this.apply();
  }

  private apply(): void {
    const a = ((this.tod - SUNRISE) / DAYLEN) * Math.PI;
    const sx = Math.cos(a);
    const sy = Math.sin(a);
    this.sunDir.set(sx, sy * 0.883, sy * 0.469).normalize();
    this.moonDir.set(-sx, -sy * 0.743, -sy * 0.669).normalize();
    const e = this.sunDir.y;
    const day = smooth(-0.12, 0.2, e);
    const night = 1 - smooth(-0.18, -0.04, e);
    const gold = (1 - smooth(0.08, 0.6, e)) * smooth(-0.14, 0, e);
    const pink = smooth(-0.16, -0.02, e) * (1 - smooth(0, 0.16, e));
    this.night = night;
    const mix3 = (nightC: THREE.Color, dayC: THREE.Color, goldC: THREE.Color): THREE.Color =>
      nightC.clone().lerp(dayC.clone().lerp(goldC, gold), day);

    const zenith = mix3(PAL.nightZenith, PAL.dayZenith, PAL.goldZenith);
    const horizon = mix3(PAL.nightHorizon, PAL.dayHorizon, PAL.goldHorizon).lerp(PAL.pink, pink * 0.8);
    zenith.lerp(PAL.pink, pink * 0.25);
    (this.u.uZenith.value as THREE.Color).copy(zenith);
    (this.u.uHorizon.value as THREE.Color).copy(horizon);
    (this.u.uGround.value as THREE.Color).copy(horizon).multiplyScalar(0.42);
    const sunCol = PAL.sunLow.clone().lerp(PAL.sunHigh, smooth(0.05, 0.7, e));
    (this.u.uSunCol.value as THREE.Color).copy(sunCol);
    this.u.uNight.value = night;
    this.u.uMoon.value = night * smooth(-0.02, 0.2, this.moonDir.y);

    // one light: the sun until it is well down, then the moon
    const sunI = 3.1 * smooth(-0.03, 0.22, e);
    const moonI = 0.95 * smooth(-0.06, -0.14, e) * smooth(0, 0.25, this.moonDir.y);
    const dir = e > -0.06 ? this.sunDir : this.moonDir;
    this.sun.color.copy(e > -0.06 ? sunCol : PAL.moon);
    this.sun.intensity = e > -0.06 ? sunI : moonI;
    const target = this.sun.target.position;
    this.sun.position.copy(target).addScaledVector(dir, 230);

    this.hemi.color.copy(mix3(PAL.nightHemiSky, PAL.dayHemiSky, PAL.goldHemiSky));
    this.hemi.groundColor.copy(PAL.nightHemiGround.clone().lerp(PAL.dayHemiGround, day));
    this.hemi.intensity = 1.25 - 0.1 * night;

    this.fog.color.copy(horizon).multiplyScalar(0.96);
    this.fog.near = 90 + 80 * day;
    this.fog.far = 400 + 220 * day;
  }
}
