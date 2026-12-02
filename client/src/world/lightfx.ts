// The shaders' light, over the whole picture. Nothing in it sharpens or
// outlines: the drawn pixels stay as soft as they're drawn, and light is
// only ever added to them, the way real light behaves.
//
// - Sunlight comes from the sun's side of the sky, warm (golden at the ends
//   of the day), and what it reaches less goes a little cool.
// - What's bright glows softly into the air round it (a gentle diffusion,
//   like a good lens), the lamps and lit windows bloom by night, and the
//   brightest throw a wide, faint halo.
// - Low sun: shafts of it fan across the land from its side (no sky in the
//   picture), or, in the cinematic view, real god rays stream from the sun
//   past whatever stands against the sky.
// - Highlights roll off softly as film does rather than clipping, the shade
//   and the light are toned cool and warm by the hour (without adding
//   colour: that's the vibrant grade), and the corners darken a touch.
//
// After the colour grade. What's bright is first drawn off on its own and
// blurred (a true gaussian, so the bloom and the halo round a light are as
// smooth as the light itself: no grain, no speckle), and the light is laid
// back over the picture from that.

import { BlurFilter, Filter, type FilterSystem, GlProgram, type RenderSurface, Texture, TexturePool, defaultFilterVert } from "pixi.js";

const FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uBloom;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;
uniform vec4 uLight;  // bloom, its threshold, the soft glow off what's bright, vignette
uniform vec4 uWarm;   // the light's colour, how dark it is
uniform vec4 uCool;   // the shade's colour, how much the tones are split
uniform vec4 uSun;    // where the sun is (screen, 0-1: off the top in the views with no sky), its light washing in, god rays
uniform vec4 uSky;    // the horizon (screen, 0-1; below 0: no sky in the picture), shafts of sun, the time (s)

vec3 at(vec2 uv) {
  return texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw)).rgb;
}

// What's bright, already blurred smooth.
vec3 lit(vec2 uv) {
  return texture(uBloom, clamp(uv, uInputClamp.xy, uInputClamp.zw)).rgb;
}

float lum(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// (Interleaved gradient noise: a different turn at each pixel, evenly spread.)
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 screenIn(vec3 a, vec3 b) {
  return 1.0 - (1.0 - clamp(a, 0.0, 1.0)) * (1.0 - clamp(b, 0.0, 1.0));
}

void main(void) {
  vec2 uv = vTextureCoord;
  vec4 here = texture(uTexture, uv);
  vec3 c = here.rgb;
  vec2 px = uInputSize.zw;
  // Where this is on the screen (0-1 across and down).
  vec2 sp = uv * uInputSize.xy / uOutputFrame.zw;

  // The light in the air, from what's bright blurred smooth: a soft glow right round it,
  // bloom further out, and a wide faint halo (each a ring of taps over the already-smooth light).
  vec3 soft = lit(uv);
  vec3 bloom = soft * 0.5;
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5235988;
    vec2 d = vec2(cos(a), sin(a)) * px;
    bloom += lit(uv + d * 18.0) * 0.06 + lit(uv + d * 34.0) * 0.0317;
    halo += lit(uv + d * 52.0) + lit(uv + d * 84.0) * 0.6;
  }
  bloom /= 1.6;
  halo /= 19.2;

  // Sunlight from its side of the sky: what it falls on most is lit warm, in its own colours.
  vec2 sun = uSun.xy;
  float wash = (1.0 - smoothstep(0.0, 1.35, distance(sp, sun))) * uSun.z;
  c *= 1.0 + (uWarm.rgb - 1.0) * wash * 0.7 + wash * 0.07;

  // Shafts of low sun fanning across the land from its side, drifting slowly (no sky in the picture).
  float shafts = 0.0;
  if (uSky.y > 0.001) {
    vec2 v = sp - sun;
    float ang = atan(v.x, v.y);
    float t = uSky.z;
    float b = (0.5 + 0.5 * sin(ang * 11.0 + t * 0.08)) * (0.5 + 0.5 * sin(ang * 17.0 - t * 0.05 + 1.3));
    b *= 0.6 + 0.4 * sin(ang * 5.0 + t * 0.03 + 0.4);
    shafts = smoothstep(0.18, 0.85, b) * (1.0 - smoothstep(0.15, 1.75, length(v))) * uSky.y;
  }

  // God rays (the cinematic view): the sky's light streaming from the sun toward you, past
  // whatever stands against it (the trees, the roofs: dark, they let none through).
  vec3 rays = vec3(0.0);
  if (uSun.w > 0.001 && uSky.x > 0.0) {
    vec2 sunUv = sun * uOutputFrame.zw / uInputSize.xy;
    vec2 stepUv = (sunUv - uv) / 24.0;
    vec2 q = uv + stepUv * (0.5 + (ign(gl_FragCoord.xy + 11.0) - 0.5) * 0.35);
    float fade = 1.0;
    for (int i = 0; i < 24; i++) {
      q += stepUv;
      vec2 qs = q * uInputSize.xy / uOutputFrame.zw;
      vec3 s = at(q);
      // (Only the open sky gives light, the more the nearer the sun.)
      float open = step(qs.y, uSky.x) * smoothstep(0.5, 0.92, lum(s)) * (1.0 - smoothstep(0.0, 0.55, distance(qs, sun)));
      rays += s * open * fade;
      fade *= 0.955;
    }
    rays = rays / 24.0 * uSun.w;
  }

  // All of it in the air, screened in (it never blows out).
  vec3 tint = mix(vec3(1.0), uWarm.rgb, 0.6);
  vec3 glow = soft * uLight.z * tint + (bloom + halo * (0.5 + uWarm.a * 0.9)) * uLight.x * tint + rays * uWarm.rgb * 0.85 + shafts * uWarm.rgb * vec3(0.5, 0.43, 0.3);
  c = screenIn(c, glow);
  // Highlights rolled off, not clipped.
  vec3 over = max(c - 0.8, 0.0);
  c = c - over + over / (1.0 + over * 2.2);
  // Cool in the shade, warm in the light: by the tone, not the colour (as much colour as there was).
  float l = lum(c);
  vec3 tone = mix(uCool.rgb, uWarm.rgb, smoothstep(0.05, 0.8, l));
  vec3 split = c * tone;
  split *= l / max(lum(split), 0.001);
  c = mix(c, split, uCool.a);
  // The corners, a little darker.
  vec2 p = sp - 0.5;
  c *= 1.0 - uLight.w * smoothstep(0.4, 0.95, length(p * vec2(1.0, 0.85)));
  finalColor = vec4(c, here.a);
}
`;

/** The sky in the picture (the cinematic view outdoors): the horizon and the sun, as shares of the screen. */
export interface SkySeen {
  horizon: number;
  sun: { x: number; y: number; clear: number } | null;
}

/** Just what's bright (over `uThr`), the rest black: for blurring into the glow. */
const BRIGHT = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uBright;
void main(void) {
  vec3 c = texture(uTexture, vTextureCoord).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  finalColor = vec4(c * smoothstep(uBright.x, uBright.x + 0.3, l), 1.0);
}
`;

export class LightFx extends Filter {
  private bright = new Filter({
    glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: BRIGHT, name: "light-fx-bright" }),
    resources: { b: { uBright: { value: new Float32Array([0.75, 0, 0, 0]), type: "vec4<f32>" } } },
  });
  private blur = new BlurFilter({ strength: 9, quality: 3, kernelSize: 9 });

  constructor() {
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: FRAG, name: "light-fx" }),
      resources: {
        uBloom: Texture.EMPTY.source,
        light: {
          uLight: { value: new Float32Array([0.5, 0.75, 0.25, 0.2]), type: "vec4<f32>" },
          uWarm: { value: new Float32Array([1, 0.97, 0.92, 0]), type: "vec4<f32>" },
          uCool: { value: new Float32Array([0.92, 0.96, 1.08, 0.25]), type: "vec4<f32>" },
          uSun: { value: new Float32Array([0.5, -0.3, 0, 0]), type: "vec4<f32>" },
          uSky: { value: new Float32Array([-1, 0, 0, 0]), type: "vec4<f32>" },
        },
      },
      resolution: "inherit",
    });
  }

  /**
   * How it's lit: `dark` (0 day, 1 night), `golden` (0–1: low sun), indoors
   * or not; `bloom` the bloom setting; `sunX` where the sun is across the
   * sky (0 left … 1 right); `sky` the sky in the picture, if there is one;
   * `t` the time (s), for the shafts' slow drift; `sunRays` the setting.
   */
  set(dark: number, golden: number, indoors: boolean, bloom: boolean, sunX = 0.5, sky: SkySeen | null = null, t = 0, sunRays = true) {
    const u = this.resources.light.uniforms as { uLight: Float32Array; uWarm: Float32Array; uCool: Float32Array; uSun: Float32Array; uSky: Float32Array };
    const day = indoors ? 0 : 1 - dark;
    // The sun: off the top of the screen on its side (higher at noon), or where it is in the cinematic sky.
    const high = 1 - golden;
    const seen = sky?.sun ?? null;
    const sx = seen ? seen.x : sunX;
    const sy = seen ? seen.y : sky ? sky.horizon - 0.08 : -0.15 - high * 0.35;
    // God rays when the cinematic sky has the sun in it; shafts when there's no sky to see (low sun most).
    // (Off (⚙️ sun rays): neither.)
    const rays = sunRays && seen ? day * seen.clear * (0.35 + golden * 0.55) : 0;
    const shafts = sunRays && !sky ? day * (0.08 + golden * 0.9) : 0;
    u.uSun.set([sx, sy, day * (0.4 + golden * 0.7), rays]);
    u.uSky.set([sky ? sky.horizon : -1, shafts, t % 10000, 0]);
    // By night the lamps glow out into the dark; by day only what's truly bright does.
    // (Only what really shines blooms: lit ground, lit up as it is now, doesn't.)
    const amount = bloom ? (indoors ? 0.6 : 0.4 + dark * 0.5) : 0;
    const threshold = indoors ? 0.7 : 0.86 - dark * 0.26;
    // The soft glow: a breath of it by day, more in the golden hour and round the night's lights.
    // (Less of it with the sun low in the cinematic sky: its rays are glow enough, and it'd fog the picture.)
    const soft = bloom ? (indoors ? 0.32 : 0.22 + golden * (seen ? 0.02 : 0.14) + dark * 0.2) : 0;
    u.uLight.set([amount, threshold, soft, indoors ? 0.22 : 0.2]);
    // Warm sun, golden at the ends of the day, the lamps' amber by night; the shade blue.
    const warm: [number, number, number] = dark > 0.5 ? [1.08, 0.93, 0.76] : [1.03 + golden * 0.08, 1.0 - golden * 0.05, 0.95 - golden * 0.16];
    u.uWarm.set([...warm, dark]);
    u.uCool.set(dark > 0.5 ? [0.84, 0.9, 1.14, 0.38] : [0.92, 0.96, 1.08, 0.24 + golden * 0.12]);
    this.resources.light.update();
    (this.bright.resources.b.uniforms as { uBright: Float32Array }).uBright[0] = threshold;
    this.bright.resources.b.update();
  }

  /** What's bright, drawn off and blurred smooth; then the light, from it, over the picture. */
  apply(filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean) {
    const a = TexturePool.getSameSizeTexture(input);
    const b = TexturePool.getSameSizeTexture(input);
    filterManager.applyFilter(this.bright, input, a, true);
    this.blur.apply(filterManager, a, b, true);
    this.resources.uBloom = b.source;
    filterManager.applyFilter(this, input, output, clearMode);
    // (Let go of it: the pool may free it, and it mustn't be bound when it does.)
    this.resources.uBloom = Texture.EMPTY.source;
    TexturePool.returnTexture(a);
    TexturePool.returnTexture(b);
  }
}
