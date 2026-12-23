// Ombre di contatto calcolate dai thread (attributo shade): scuriscono fughe, canali e cavità.
export const apart = { value: 0 }; // 0 = oggetto montato, 1 = esploso

export function occlude(material, key) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before.call(material, s, r);
    s.uniforms.apart = apart;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 shade; uniform float apart; varying float vShade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = mix(shade.x, shade.y, apart);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float open = clamp(vShade, 0.0, 1.0); open = 0.24 + 0.76 * open;
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= mix(open, 1.0, 0.15);
        reflectedLight.directDiffuse *= mix(open, 1.0, 0.45); reflectedLight.directSpecular *= mix(open, 1.0, 0.3);`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
