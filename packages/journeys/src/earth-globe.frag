#version 300 es
precision highp float;
uniform sampler2D uMap;
uniform mat3 uBasis;             // local east, north, toward camera
uniform vec3 uSun, uPin, uCuts, uFaceA, uFaceB;
uniform vec2 uOzone;
uniform float uSample;
uniform vec2 uSize;
uniform float uRadius, uScale;
uniform int uMode, uLayer;
uniform bool uSunlight;
out vec4 outColor;

const float PI = 3.14159265359;
const vec3 cyan = vec3(0.31, 0.76, 1.0);

// Day-map coordinates: north at the top, Greenwich at half width.
// Wrap the U derivative too: mip selection must not blur the date line.
vec3 albedo(vec3 n) {
  float lon = abs(n.z) + abs(n.x) > 1e-6 ? atan(n.x, n.z) : 0.;
  vec2 uv = vec2(.5 + lon / (2. * PI), .5 - asin(clamp(n.y, -1., 1.)) / PI);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  return textureGrad(uMap, uv, dx, dy).rgb;
}

// The visible atmospheric limb has the same two clipping planes as the
// solid. At a tangent, z = 0. Use a pixel-wide feather in projected
// distance, not a fixed angle: it stays sharp on zoom and high-DPI screens.
float cutAtLimb(vec3 face, vec2 p, float px) {
  float projected = length(face.xy);
  // Looking straight at a section plane: tangent rays lie ON that plane.
  // Use the near hemisphere to distinguish an exposed face from a back cut.
  if (projected < 1.e-5) return step(0., face.z);
  // Feather the outer haze toward its surviving side only. Extending the
  // feather into the removed side would draw a blue arc over empty space.
  float haze = .65 * max(0., length(p) - 1.);
  return smoothstep(-px - haze, px, dot(p, face.xy) / projected);
}

// Selected layer boundary and view-dependent shading of each exposed face.
vec3 rock(float radius, float foreshortening) {
  int i = radius >= uCuts.x ? 0 : radius >= uCuts.y ? 1 : radius >= uCuts.z ? 2 : 3;
  vec4 tops = vec4(1., uCuts), bases = vec4(uCuts, 0.);
  float depth = (tops[i] - radius) / (tops[i] - bases[i]);
  vec3 a = i == 0 ? vec3(.61,.42,.29) : i == 1 ? vec3(.59,.20,.13) :
           i == 2 ? vec3(.95,.44,.08) : vec3(1.,.83,.37);
  vec3 b = i == 0 ? vec3(.95,.78,.54) : i == 1 ? vec3(.98,.36,.12) :
           i == 2 ? vec3(1.,.79,.20) : vec3(1.,.99,.82);
  vec3 c = mix(a,b,depth) * (.56 + .44 * foreshortening);
  if (i != uLayer) return c * .74;
  float edge = min(tops[i] - radius, radius - bases[i]);
  float line = 1. - smoothstep(0., 2.5 * uScale / uRadius, edge);
  return mix(c, vec3(1.), .78 * line);
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * uSize) / uRadius;
  float r = length(p), px = 1. / uRadius;
  // Front ray/sphere intersection in camera space. No raster-scale depth map.
  vec3 eye = vec3(p, sqrt(max(0., 1. - dot(p,p))));
  vec3 n = uBasis * normalize(eye);
  vec3 map = albedo(n);
  bool motion = uMode == 3;
  float incidence = dot(n, uSun);
  float day = uSunlight ? smoothstep(-.024, .024, incidence) : 1.;
  float light = uSunlight ? max(0., incidence) : eye.z;
  vec3 lit = map * (.69 + .42 * sqrt(light));
  vec3 dark = map * vec3(.115, .145, .235) + vec3(.012,.027,.056);
  vec3 color = mix(dark, lit, day);
  float limb = pow(1. - eye.z, 3.);
  color = mix(color, cyan, limb * mix(.16, .64, day));

  if (uSunlight) {
    // The thin rim follows the geometric horizon. The surrounding feather
    // softens the boundary visually; it is not a twilight prediction.
    float edge = abs(incidence) / max(1.e-6, fwidth(incidence));
    color = mix(color,vec3(1.,.80,.43),.48*(1.-smoothstep(.1,1.2,edge/uScale)));
  }
  if (motion) {
    // The pin's actual latitude on the visible hemisphere. Colour its lit
    // arc using the very same terminator, not an independent clock.
    float distanceToParallel = abs(n.y-uPin.y)/max(1.e-6,fwidth(n.y));
    float trace = 1.-smoothstep(.15,1.12,distanceToParallel/uScale);
    color = mix(color,mix(vec3(.5,.76,1.),vec3(1.,.85,.38),day),.85*trace);
  }
  if (uMode == 1 && r <= 1. && dot(eye,uFaceA) > 0. && dot(eye,uFaceB) > 0.) {
    // Orthographic ray enters the removed wedge at the spherical surface.
    // The first exit plane still inside the sphere is the visible rock.
    float a = uFaceA.z > 1e-6 ? -dot(p,uFaceA.xy) / uFaceA.z : -2.;
    float b = uFaceB.z > 1e-6 ? -dot(p,uFaceB.xy) / uFaceB.z : -2.;
    float z = max(a,b);
    if (z < -eye.z || z > eye.z) { outColor = vec4(0.); return; }
    color = rock(min(1., length(vec3(p,z))), a > b ? uFaceA.z : uFaceB.z);
  }
  if (uMode != 1) {
    vec3 point = transpose(uBasis) * uPin;
    if (point.z > .001) {
      float d = length((p - point.xy) * uRadius) / uScale;
      float ring = 1. - smoothstep(.8, 1.9, abs(d - 7.));
      float marker = 1. - smoothstep(2., 3., d);
      color = mix(color,vec3(.02,.08,.17),.84 * (1.-smoothstep(8.,11.,d)));
      color = mix(color,vec3(1.,.83,.36),marker);
      color = mix(color,vec3(1.),ring);
    }
  }
  float outside = max(0., r - 1.);
  vec4 halo = vec4(cyan, (.10+.58*day) * exp(-outside * 37.));
  if (uMode == 2) {
    // Equal graphic intervals, NOT equal km. No hard exosphere boundary.
    float h = outside * 10.;
    float glow = 1. - smoothstep(.28,.52,abs(h - float(uLayer) - .5));
    // Schematic concentration range in the stratosphere, not a measured profile.
    float ozone = smoothstep(uOzone.x-.06,uOzone.x+.06,h) * (1.-smoothstep(uOzone.y-.06,uOzone.y+.06,h));
    vec3 sky = mix(vec3(.17,.65,1.),vec3(.20,.22,.52),smoothstep(0.,4.7,h));
    sky = mix(sky,vec3(.84,.51,.99),.78 * ozone);
    sky = mix(sky,vec3(.8,.96,1.),.44 * glow);
    float fade = 1. - smoothstep(4.,5.2,h);
    halo = vec4(sky, min(1.,.82 * exp(-h * .27) + .49 * glow + .21 * ozone) * fade);
    if (uSample >= 0.) {
      float cursor = 1. - smoothstep(.25,1.35,abs(h-uSample) * uRadius / (10.*uScale));
      halo = mix(halo,vec4(1.,.88,.46,1.),cursor);
    }
  }
  float rimBlend = smoothstep(1. - px, 1. + px, r);
  outColor = mix(vec4(color,1.), halo, rimBlend);
  // WebKitGTK and Chromium composite WebGL with premultiplied alpha.
  outColor.rgb *= outColor.a;
  if (uMode == 1 && r > 1. - px) {
    float removed = cutAtLimb(uFaceA, p, px) * cutAtLimb(uFaceB, p, px);
    // Do not merely make the halo transparent: the original sphere colour
    // also bleeds across its antialiased edge. Keep any visible rock on
    // the inside, but leave genuinely empty space beyond the section.
    vec4 exposed = r < 1. ? vec4(color, 1.) * (1. - rimBlend) : vec4(0.);
    outColor = mix(outColor, exposed, removed);
  }
}
