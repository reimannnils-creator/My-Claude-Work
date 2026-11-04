// Kombinierter Nachbearbeitungs-Shader (ein Vollbild-Pass, linearer HDR-Raum vor dem Tonemapping):
// Speed-Effekt (radiale Unschärfe + Speedlines + chromatische Aberration), Vignette (Grund + farbig),
// Vollbild-Flash, Farbkorrektur (Sättigung, Kontrast, Tönung, Lift).
import * as THREE from 'three';

export const ComboShader = {
  name: 'DDComboShader',
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uCA: { value: 0.0012 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uFlash: { value: 0 },
    uVigColor: { value: new THREE.Color(1, 0, 0) },
    uVig: { value: 0 },
    uBaseVig: { value: 0.32 },
    uSat: { value: 1.12 },
    uContrast: { value: 1.06 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uLift: { value: new THREE.Color(0, 0, 0) },
    uBlurTaps: { value: 8 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uTime, uSpeed, uCA, uFlash, uVig, uBaseVig, uSat, uContrast, uBlurTaps;
    uniform vec3 uFlashColor, uVigColor, uTint, uLift;
    varying vec2 vUv;

    float h11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }

    void main() {
      vec2 uv = vUv;
      vec2 center = vec2(0.5, 0.56);
      vec2 d = uv - center;
      float aspect = uRes.x / uRes.y;
      vec2 da = d * vec2(aspect, 1.0);
      float r = length(da);

      vec3 col;
      // chromatische Aberration wächst zum Rand und mit Tempo
      float ca = (uCA + uSpeed * 0.0065) * smoothstep(0.1, 0.95, r);
      if (uSpeed > 0.01) {
        // radiale Unschärfe zum Rand hin
        float blur = uSpeed * smoothstep(0.18, 0.95, r) * 0.085;
        vec3 acc = vec3(0.0); float wsum = 0.0;
        float jit = h11(dot(gl_FragCoord.xy, vec2(0.37, 1.13)) + uTime) * 0.9;
        for (int i = 0; i < 10; i++) {
          if (float(i) >= uBlurTaps) break;
          float t = (float(i) + jit) / uBlurTaps;
          vec2 o = -d * blur * t;
          float w = 1.0 - t * 0.6;
          acc.r += texture2D(tDiffuse, uv + o + d * ca).r * w;
          acc.g += texture2D(tDiffuse, uv + o).g * w;
          acc.b += texture2D(tDiffuse, uv + o - d * ca).b * w;
          wsum += w;
        }
        col = acc / wsum;
        // Speedlines: feine radiale Streifen am Bildrand, die nach außen jagen
        float ang = atan(da.y, da.x);
        float bands = 110.0;
        float bi = floor(ang / 6.28318 * bands);
        float hb = h11(bi * 7.13);
        float fb = abs(fract(ang / 6.28318 * bands) - 0.5);
        float lineW = smoothstep(0.22, 0.0, fb);
        float on = step(0.72, hb);
        float streak = smoothstep(0.0, 0.25, fract(r * 1.6 - uTime * (2.4 + hb * 2.5) + hb * 9.0));
        streak *= 1.0 - smoothstep(0.25, 0.7, fract(r * 1.6 - uTime * (2.4 + hb * 2.5) + hb * 9.0));
        float edge = smoothstep(0.32, 0.85, r);
        col += vec3(0.85, 0.95, 1.0) * lineW * on * streak * edge * uSpeed * 0.55;
      } else {
        col.r = texture2D(tDiffuse, uv + d * ca).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - d * ca).b;
      }

      // Farbkorrektur (linear): Kontrast um Mittelgrau, Sättigung, Tönung
      col = max(col, vec3(0.0));
      col = pow(col / 0.18 + 1e-5, vec3(uContrast)) * 0.18;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = col * uTint + uLift;

      // Vignette
      float v = smoothstep(0.42, 1.12, r);
      col *= 1.0 - uBaseVig * v;
      float vc = smoothstep(0.3, 1.0, r) * uVig;
      col = mix(col, uVigColor * (0.35 + 0.65 * l), clamp(vc, 0.0, 1.0) * 0.85);

      // Flash
      col = mix(col, uFlashColor * 1.6, clamp(uFlash, 0.0, 1.0) * 0.55) + uFlashColor * uFlash * 0.35;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
