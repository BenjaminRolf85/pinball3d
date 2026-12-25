// The "finish" of the picture: soft studio reflections per table, a room around the machine, lacquer
// reflections on the playfield, a ball that mirrors the artwork, printed plastics, marquee bulbs,
// and the final colour grade. Everything here is presentation only; physics and rules never see it.

import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { cssColor } from './playfieldArt.js';
import { paintPlastic } from './art/plasticArt.js';
import { SPOTS, lightUniforms } from './render-extras.js';

// No surface may shine brighter than this (linear, before tone mapping). Mirror-like chrome would
// otherwise return pinpoint highlights a hundred times brighter that bloom into glare.
const HIGHLIGHT_LIMIT = 1.8;
THREE.ShaderChunk.opaque_fragment = `outgoingLight = min(outgoingLight, vec3(${HIGHLIGHT_LIMIT.toFixed(2)}));\n${THREE.ShaderChunk.opaque_fragment}`;

const MM = 0.001;
const token = (name, fallback) => new THREE.Color(cssColor(name, fallback));

// ------------------------------------------------------------------ studio reflections
/** Soft boxes with feathered edges: chrome gets gradients instead of hard white bars. */
export function buildEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = token('--scene-bg', '#050408').multiplyScalar(0.8);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const im = c.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const f = (v) => { const e = Math.min(v, 63 - v) / 20; return e >= 1 ? 1 : e * e * (3 - 2 * e); };
    const v = Math.round(255 * f(x) * f(y)), i = (y * 64 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const soft = new THREE.CanvasTexture(cv);
  const panel = (color, k, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: soft, color: color.clone().multiplyScalar(k), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  const white = new THREE.Color(0xfff4e6);
  const a = token('--room-a', '#ff5a1f').lerp(white, 0.4), b = token('--room-b', '#3aa0ff').lerp(white, 0.4);
  panel(white, 5.2, 2.4, 1.0, 0, 4, 1.2); // key above the player
  panel(white, 3.0, 5.0, 0.5, 0, 2.6, -5); // strip behind the backbox
  panel(a, 6.0, 2.4, 3.4, -5, 1.5, 0); // table colours from both sides
  panel(b, 6.0, 2.4, 3.4, 5, 1.5, -1);
  panel(a, 3.0, 6, 0.9, 0, 0.7, 5);
  panel(b, 3.4, 1.0, 1.0, 2.5, 3, 3);
  panel(a, 3.4, 1.0, 1.0, -2.2, 3, -3);
  // two rows of small bulbs give the chrome its sparkle
  const bulb = new THREE.SphereGeometry(0.07, 8, 6);
  for (let i = 0; i < 9; i++) for (const x of [-1.7, 1.7]) {
    const m = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: white.clone().multiplyScalar(26), toneMapped: false }));
    m.position.set(x, 3.0, -3.2 + i * 0.8); s.add(m);
  }
  const tex = pm.fromScene(s, 0.02).texture;
  pm.dispose(); soft.dispose();
  return tex;
}

// ------------------------------------------------------------------ the room
/** Polished floor with the cabinet's underglow, and a dark wall that picks up the table's colours. */
/**
 * The place the machine stands in, one per table: a concert stage with moving spotlights and a crowd,
 * a jungle clearing at dusk, a burning city seen from above. All of it is painted by two small shaders
 * and stays dark enough to keep the eye on the playfield.
 */
const PLACE = {
  riff: {
    floor: `
      // stage planks with a satin varnish
      vec2 q=vec2(p.x*7.5,p.y*0.9); float row=floor(q.x); float off=hash(vec2(row,3.0));
      float seam=max(smoothstep(0.46,0.5,abs(fract(q.x)-0.5)),smoothstep(0.494,0.5,abs(fract(q.y+off)-0.5)));
      float grain=noise(vec2(p.x*70.0,p.y*5.0+row*7.0));
      col=uFloor*(0.75+0.7*hash(vec2(row,floor(q.y+off)))+0.4*grain)*(1.0-0.65*seam);
      // four moving heads sweep over it
      for(int i=0;i<4;i++){ float f=float(i); float s=i<2?-1.0:1.0;
        vec2 c=vec2(s*(1.15+0.35*sin(uTime*0.31+f*1.9)),-0.1+0.95*sin(uTime*0.23+f*2.3)); float d=length((p-c)*vec2(1.0,0.8));
        float spot=smoothstep(0.54,0.26,d);
        col+=mix(uA,uB,mod(f,2.0))*spot*(0.075+0.035*uPulse)*(0.55+0.65*grain)*(1.0-0.5*seam); }`,
    wall: `
      // light cones from the rig and the front rows with their arms up
      float cone=0.0; for(int i=0;i<5;i++){ float f=float(i)-2.0; float c=f*0.55+0.22*sin(uTime*0.4+f*1.7); cone+=smoothstep(0.17,0.0,abs(a-c*(1.0+0.25*(4.0-h))))*smoothstep(0.2,3.6,h)*0.5; }
      col+=mix(uA,uB,0.5+0.5*sin(a*4.0+uTime*0.2))*cone*0.10;
      float cell=a*21.0, id=floor(cell), x=fract(cell)-0.5, tall=0.85+0.35*hash(vec2(id,2.0))+0.05*sin(uTime*5.0+id*1.3)*(0.4+uPulse);
      float head=length(vec2(x*0.34,h-tall))-0.085, body=max(abs(x)*0.34-0.12,h-tall+0.10), arm=min(length(vec2((abs(x)-0.36)*0.34,max(0.0,abs(h-tall-0.05)-0.20)))-0.030,9.0);
      float who=min(min(head,body),mix(9.0,arm,step(0.45,hash(vec2(id,8.0))))); float crowd=smoothstep(0.012,-0.012,who);
      col=mix(col,uBg*0.5,crowd); col+=mix(uA,uB,step(0.5,hash(vec2(id,5.0))))*0.07*smoothstep(0.045,0.0,abs(who))*(1.0-crowd*0.5)*smoothstep(tall-0.32,tall-0.02,h);`,
  },
  rotor: {
    floor: `
      // fern and broad leaves in three layers, dappled by the last light
      float l1=leaf(p*2.6+vec2(0.03*sin(uTime*0.5),0.0)), l2=leaf(p*3.9+7.3), l3=leaf(p*5.6+3.1);
      col=uFloor*(0.6+0.5*noise(p*9.0));
      col=mix(col,uB*0.04,l3); col=mix(col,uB*0.062,l2); col=mix(col,uB*0.095,l1);
      float sun=smoothstep(0.52,0.78,noise(p*1.5+vec2(uTime*0.02,0.0))*0.65+noise(p*3.7-uTime*0.015)*0.35);
      col*=0.7+1.5*sun; col+=uA*sun*0.018;
      // glow of the camp fire on the left
      float fire=exp(-length(p-vec2(-0.62,0.25))*1.9)*(0.85+0.15*sin(uTime*9.0)*sin(uTime*5.3)); col+=uA*fire*0.085*(0.4+l1+0.5*l2);`,
    wall: `
      // dusk behind the hills, palms in front
      vec3 dusk=mix(uA*vec3(0.9,0.55,0.35),vec3(0.10,0.05,0.16),smoothstep(0.4,3.4,h)); col=uBg+dusk*0.20*smoothstep(4.6,0.6,h);
      float sunD=length(vec2((a+0.25)*3.4,h-1.35)); col+=uA*0.30*smoothstep(0.52,0.47,sunD)+uA*0.10*exp(-sunD*1.6);
      float hill=0.75+0.55*noise(vec2(a*2.6,1.0))+0.16*noise(vec2(a*9.0,4.0)); col=mix(col,uBg+uB*0.02,smoothstep(0.03,-0.03,h-hill));
      for(int i=0;i<9;i++){ float f=float(i); float c=-1.55+f*0.39+0.16*hash(vec2(f,1.0)); float top=1.7+0.9*hash(vec2(f,2.0)); float x=(a-c-0.05*sin(h*0.9+f))*6.6;
        float trunk=smoothstep(0.055,0.035,abs(x))*step(h,top); vec2 v=vec2(x,h-top); float r=length(v), an=atan(v.y,v.x);
        float frond=smoothstep(0.10,0.02,abs(sin(an*3.5+0.6*r+f)))*smoothstep(0.95,0.75,r+0.35*max(0.0,v.y))*step(-0.75,v.y); col=mix(col,uBg*0.6,max(trunk,frond)); }`,
  },
  alien: {
    floor: `
      // the city at night from high above: blocks, streets, traffic, fires, a scanning ring
      vec2 q=vec2(p.x*0.985-p.y*0.17,p.x*0.17+p.y*0.985)*vec2(3.1,2.5); vec2 id=floor(q), f=fract(q); vec2 e=min(f,1.0-f);
      float big=step(0.5,1.0-step(0.5,mod(id.x,4.0))); float street=max(smoothstep(0.05+0.04*big,0.0,e.x),smoothstep(0.05,0.0,e.y));
      col=uFloor*(0.6+0.5*hash(id))+uB*0.012*hash(id+4.0);
      vec2 w=fract(f*9.0)-0.5; float lit=step(0.66,hash(floor(f*9.0)+id*13.0))*smoothstep(0.30,0.16,max(abs(w.x),abs(w.y)))*(1.0-street);
      col+=mix(vec3(1.0,0.62,0.25),uB*1.3,step(0.7,hash(id+9.0)))*lit*0.075*(0.4+0.6*hash(floor(f*9.0)+id));
      col+=vec3(1.0,0.55,0.18)*street*0.045;
      float car=smoothstep(0.045,0.0,abs(f.x-0.015))*smoothstep(0.93,1.0,fract(q.y*1.3-uTime*0.35*(hash(vec2(id.x,1.0))>0.5?1.0:-1.0)+hash(vec2(id.x,6.0)))); col+=vec3(1.0,0.9,0.7)*car*0.35;
      float bf=step(0.90,hash(id+21.0)); vec2 fv=f-0.5; col+=vec3(1.0,0.40,0.09)*bf*(exp(-dot(fv,fv)*70.0)*0.5+exp(-dot(fv,fv)*12.0)*0.10)*(0.75+0.25*sin(uTime*8.0+hash(id)*40.0));
      float ring=mod(uTime*0.42,3.6); col+=uA*0.11*smoothstep(0.05,0.0,abs(r-ring))*exp(-r*0.55);`,
    wall: `
      // stars, two far saucers, a broken skyline
      vec2 q=vec2(a*46.0,h*9.0); vec2 id=floor(q); float st=step(0.955,hash(id))*smoothstep(0.34,0.0,length(fract(q)-0.5)); col+=vec3(0.75,0.85,1.0)*st*0.5*(0.6+0.4*sin(uTime*2.0+hash(id+2.0)*40.0))*smoothstep(1.0,2.6,h);
      for(int i=0;i<2;i++){ float f=float(i); vec2 v=vec2((a+0.75-1.6*f-0.08*sin(uTime*0.3+f))*6.6,h-3.1-0.15*sin(uTime*0.5+f*2.0)); float hull=length(v*vec2(1.0,3.6))-0.42; col=mix(col,uBg+uB*0.05,smoothstep(0.02,-0.02,hull)); col+=uA*0.35*smoothstep(0.05,0.0,abs(hull))*step(v.y,0.02); col+=uA*0.05*smoothstep(0.30,0.0,abs(v.x)*(1.0/(1.0-v.y*0.6)))*step(v.y,0.0)*smoothstep(-2.4,0.0,v.y); }
      float cx=a*17.0, bi=floor(cx), bh=0.7+1.5*hash(vec2(bi,1.0))*hash(vec2(bi,4.0))+0.12*step(0.5,fract(cx*2.0))*hash(vec2(bi,3.0)); float bld=step(h,bh);
      col=mix(col,uBg*0.7+uB*0.015,bld); vec2 wq=vec2(fract(cx)*6.0,h*9.0); float wl=step(0.62,hash(floor(wq)+bi*7.0))*step(0.25,fract(wq.x))*step(0.35,fract(wq.y)); col+=mix(vec3(1.0,0.6,0.25),uB,step(0.75,hash(vec2(bi,9.0))))*wl*bld*0.11;`,
  },
};

export function buildRoom(theme = 'riff') {
  const uniforms = {
    uA: { value: token('--room-a', '#ff5a1f') }, uB: { value: token('--room-b', '#3aa0ff') },
    uFloor: { value: token('--room-floor', '#0c0a10') }, uBg: { value: token('--scene-bg', '#050408') },
    uTime: { value: 0 }, uPulse: { value: 0 }, uAlarm: { value: 0 },
  };
  const place = PLACE[theme] || PLACE.riff;
  const vertexShader = 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const head = `varying vec3 vW; uniform vec3 uA,uB,uFloor,uBg; uniform float uTime,uPulse,uAlarm;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    float leaf(vec2 p){ vec2 i=floor(p),f=fract(p)-0.5; float a=hash(i)*6.283; f+=(vec2(hash(i+5.0),hash(i+9.0))-0.5)*0.35; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f;
      float w=0.17*(1.0-pow(min(1.0,abs(f.y)*2.15),2.0)); return smoothstep(w,w-0.03,abs(f.x))*(1.0-0.5*smoothstep(0.022,0.0,abs(f.x)))*(0.55+0.45*hash(i+2.0)); }`;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), new THREE.ShaderMaterial({
    uniforms, vertexShader,
    fragmentShader: `${head}
      void main(){
        vec2 p=vW.xz; float r=length(p); vec3 col=vec3(0.0);
        ${place.floor}
        // glow from under the cabinet, one colour per side
        vec2 d=abs(p-vec2(0.0,0.02))-vec2(0.27,0.6); float sd=length(max(d,0.0))+min(max(d.x,d.y),0.0);
        vec3 neon=mix(uA,uB,smoothstep(-0.55,0.55,p.x+0.25*p.y)); neon=mix(neon,vec3(1.0,0.05,0.03),uAlarm);
        col+=neon*exp(-max(sd,0.0)*3.4)*(0.075+0.045*uPulse);
        col=mix(col,vec3(0.35,0.01,0.005)*(0.3+col*3.0),uAlarm*0.6);
        col=mix(col,uBg,smoothstep(1.7,5.4,r));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.92;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.6, 7, 48, 1, true), new THREE.ShaderMaterial({
    uniforms, vertexShader, side: THREE.BackSide, depthWrite: false,
    fragmentShader: `${head}
      void main(){
        float a=atan(vW.x,-vW.z), h=vW.y+0.92;
        vec3 neon=mix(uA,uB,smoothstep(-0.9,0.9,a)); neon=mix(neon,vec3(1.0,0.05,0.03),uAlarm);
        vec3 col=uBg+neon*(0.07*exp(-h*0.9)+0.025*exp(-pow(h-2.2,2.0)*0.8));
        ${place.wall}
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  wall.position.y = 2.58; wall.renderOrder = -5;
  const group = new THREE.Group(); group.add(floor, wall);
  return { group, uniforms };
}

// ------------------------------------------------------------------ playfield lacquer (planar reflection)
export class Lacquer {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    this.cam = new THREE.PerspectiveCamera();
    this.uniforms = { tRefl: { value: this.rt.texture }, uReflMat: { value: new THREE.Matrix4() }, uRefl: { value: 0 }, uReflPx: { value: new THREE.Vector2(0.002, 0.002) } };
    this.lights = lightUniforms();
    this._n = new THREE.Vector3(0, 1, 0); this._o = new THREE.Vector3(); this._v = new THREE.Vector3(); this._t = new THREE.Vector3();
    this._rot = new THREE.Matrix4(); this._pl = new THREE.Plane(); this._c = new THREE.Vector4(); this._q = new THREE.Vector4();
  }

  /** Adds the reflection to a MeshStandardMaterial lying in the plane y = 0. */
  apply(mat) {
    const u = this.uniforms;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, this.lights);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPfW = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfW; uniform sampler2D tRefl; uniform mat4 uReflMat; uniform float uRefl; uniform vec2 uReflPx;\nuniform vec4 uSpot[' + SPOTS + ']; uniform vec3 uSpotC[' + SPOTS + ']; uniform vec4 uDisco; uniform vec3 uDiscoA,uDiscoB;')
        .replace('#include <opaque_fragment>', `
          {
            // moving light pools and the mirror ball's dots tint the artwork, they never add white glare
            vec3 lit = vec3(0.0);
            for (int i = 0; i < ${SPOTS}; i++) { float d = length(vPfW.xz - uSpot[i].xy) / uSpot[i].z; lit += uSpotC[i] * smoothstep(1.0, 0.35, d); }
            if (uDisco.w > 0.01) {
              vec2 q = vPfW.xz - uDisco.xy; float rr = length(q);
              vec2 g = vec2(atan(q.y, q.x) * 2.5465 + uDisco.z * 1.3, log(rr + 0.03) * 4.2); vec2 ic = floor(g); vec2 f = fract(g) - 0.5;
              float odd = mod(ic.x + ic.y, 2.0);
              lit += mix(uDiscoA, uDiscoB, odd) * smoothstep(0.36, 0.2, length(f)) * uDisco.w * 1.1 * smoothstep(0.75, 0.2, rr);
            }
            outgoingLight += diffuseColor.rgb * min(lit, vec3(1.6));
          }
          if (uRefl > 0.001) {
            vec4 rc = uReflMat * vec4(vPfW, 1.0); vec2 ruv = rc.xy / rc.w;
            // lacquer smears a mirror image towards the viewer: thin bright edges turn into a soft sheen
            vec3 rf = vec3(0.0); float rw = 0.0;
            for (int i = 0; i < 9; i++) { float t = (float(i) - 4.0) * 0.25; float w = 1.0 - 0.55 * abs(t); vec2 o = vec2(mod(float(i), 2.0) * 1.8 - 0.9, t * (1.5 + 6.5 * abs(t)));
              rf += w * min(texture2D(tRefl, ruv + o * uReflPx).rgb, vec3(1.3)); rw += w; }
            rf /= rw;
            float ct = clamp(normalize(cameraPosition - vPfW).y, 0.0, 1.0);
            outgoingLight += rf * uRefl * (0.10 + 0.75 * pow(1.0 - ct, 3.0));
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'lacquer';
    mat.needsUpdate = true;
  }

  /** Renders the mirrored scene. hide: objects that lie in or under the plane. */
  update(renderer, scene, camera, w, h, hide) {
    if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.uniforms.uReflPx.value.set(0.9 / w, 0.9 / h); }
    const v = this.cam, n = this._n, o = this._o;
    camera.updateMatrixWorld();
    const cp = this._v.setFromMatrixPosition(camera.matrixWorld);
    if (cp.y < 0.05) { this.uniforms.uRefl.value = 0; return; }
    this._rot.extractRotation(camera.matrixWorld);
    this._t.set(0, 0, -1).applyMatrix4(this._rot).add(cp); this._t.y *= -1;
    v.position.set(cp.x, -cp.y, cp.z);
    v.up.set(0, 1, 0).applyMatrix4(this._rot).reflect(n);
    v.lookAt(this._t);
    v.updateMatrixWorld();
    v.projectionMatrix.copy(camera.projectionMatrix);
    this.uniforms.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // clip everything below the playfield (oblique near plane)
    this._pl.setFromNormalAndCoplanarPoint(n, o.set(0, 0.0012, 0)).applyMatrix4(v.matrixWorldInverse);
    const c = this._c.set(this._pl.normal.x, this._pl.normal.y, this._pl.normal.z, this._pl.constant), P = v.projectionMatrix.elements;
    const q = this._q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c.multiplyScalar(2 / c.dot(q));
    P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const vis = hide.map((x) => x.visible);
    hide.forEach((x) => { x.visible = false; });
    const auto = renderer.shadowMap.autoUpdate, prev = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, v);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
    hide.forEach((x, i) => { x.visible = vis[i]; });
  }
}

// ------------------------------------------------------------------ the ball mirrors the artwork below it
/** Chrome ball that mirrors the artwork below it. own.uSharp fades the engraving out while it spins fast. */
export function mirrorBall(mat, uniforms, own) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBallW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBallW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBallW; uniform sampler2D tField; uniform float uField,uSharp; uniform vec2 uSize;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuse * 0.94, diffuseColor.rgb, uSharp);')
      .replace('#include <opaque_fragment>', `
        {
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          vec3 rd = reflect(normalize(vBallW - cameraPosition), wn);
          if (rd.y < -0.01 && vBallW.y > 0.0) {
            vec3 hit = vBallW + rd * (vBallW.y / -rd.y);
            vec2 fuv = vec2(hit.x / uSize.x + 0.5, hit.z / uSize.y + 0.5);
            vec2 e = smoothstep(vec2(0.0), vec2(0.02), fuv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - fuv);
            vec3 art = texture2D(tField, fuv).rgb * uField * diffuseColor.rgb;
            // the contact point is in the ball's own shadow
            art *= smoothstep(0.0, 0.022, length(hit.xz - vBallW.xz) + 0.004);
            outgoingLight = mix(outgoingLight, art * 1.15 + outgoingLight * 0.62 + vec3(0.05), e.x * e.y * smoothstep(0.01, 0.12, -rd.y));
          }
        }
        // a bright rim keeps the ball readable on dark artwork
        outgoingLight += vec3(0.62, 0.68, 0.78) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.4) * (0.3 + 0.45 * uField);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mirrorball';
}

// ------------------------------------------------------------------ printed plastics
/** Outline of a convex polygon grown by r mm with round corners. */
function grow(pts, r) {
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const P = area > 0 ? pts : [...pts].reverse(), n = P.length, out = [];
  const ang = (a, b) => Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
  for (let i = 0; i < n; i++) {
    const a0 = ang(P[(i + n - 1) % n], P[i]); let a1 = ang(P[i], P[(i + 1) % n]);
    while (a1 < a0) a1 += Math.PI * 2;
    const k = Math.max(1, Math.ceil((a1 - a0) / 0.3));
    for (let j = 0; j <= k; j++) { const a = a0 + ((a1 - a0) * j) / k; out.push([P[i][0] + Math.cos(a) * r, P[i][1] + Math.sin(a) * r]); }
  }
  return out;
}

export function buildPlastics(R) {
  const list = [];
  const L = R.L, theme = R.theme.id;
  const maxAniso = Math.min(8, R.renderer.capabilities.getMaxAnisotropy());
  const add = (id, kind, poly, z, seed) => {
    const { canvas, box } = paintPlastic(theme, kind, poly, seed);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    const contour = poly.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const pos = [], uv = [], nor = [], v = new THREE.Vector3();
    for (const [x, y] of poly) {
      R.wmm(x, y, z, v); pos.push(v.x, v.y, v.z); nor.push(0, 1, 0);
      uv.push((x - box.x0) / (box.x1 - box.x0), (y - box.y0) / (box.y1 - box.y0));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(tris.flat());
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.16, metalness: 0, envMapIntensity: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true; mesh.name = `print_${id}`;
    R.scene.add(mesh);
    list.push({ id, kind, mat, hit: 0 });
  };
  for (const s of L.slings) add(s.id, 'sling', grow([s.A, s.B, s.C], 3.3), theme === 'rotor' ? 30.6 : 28.9, s.id === 'L' ? 3 : 5);
  // the Vietnam table has sandbagged earth mounds instead of plastic islands
  if (theme !== 'rotor') for (const i of L.islands) add(i.id, i.id === 'strip' ? 'strip' : 'island', i.pts, i.h + 0.35, i.id.length);
  return list;
}

// ------------------------------------------------------------------ marquee bulbs on the side rails
export function buildMarquee(R, uScale) {
  const skip = { riff: (y) => [640, 880].some((q) => Math.abs(y - q) < 18), alien: (y) => [240, 300, 520, 560, 760, 820].some((q) => Math.abs(y - q) < 22) }[R.theme.id] || (() => false);
  const pos = [], phase = [], v = new THREE.Vector3();
  for (const side of [-11, R.L.table.W + 11]) for (let k = 0; k < 24; k++) {
    const y = 70 + k * 40;
    if (skip(y)) continue;
    R.wmm(side, y, 45.5, v); pos.push(v.x, v.y, v.z); phase.push(k / 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  const uniforms = { uScale, uTime: { value: 0 }, uSpeed: { value: 0 }, uGain: { value: 1 }, uColor: { value: token('--room-bulb', '#ffb347') } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aPhase; uniform float uScale,uTime,uSpeed; varying float vI;
      void main(){ float c=0.5+0.5*cos(6.2832*(aPhase-uTime)); vI=mix(0.62,0.18+1.25*c*c*c,uSpeed);
      vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(120.0,0.034*uScale/max(0.05,-mv.z)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uGain; varying float vI;
      void main(){ float d=length(gl_PointCoord-0.5)*2.0; float halo=pow(max(0.0,1.0-d),2.6); float core=smoothstep(0.24,0.12,d);
      gl_FragColor=vec4((uColor*halo*0.8+mix(uColor,vec3(1.0),0.55)*core*1.3)*vI*uGain,1.0); }`,
  }));
  pts.frustumCulled = false; pts.renderOrder = 3;
  R.scene.add(pts);
  return { pts, uniforms };
}

// ------------------------------------------------------------------ final grade
export function buildGrade() {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uShadow: { value: token('--grade-shadow', '#140a18') }, uVig: { value: 0.42 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig; uniform vec3 uShadow; varying vec2 vUv;
      float hash(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec3 c=texture2D(tDiffuse,vUv).rgb;
        c=pow(c,vec3(0.92)); c=mix(c,c*c*(3.0-2.0*c),0.16);
        float l=dot(c,vec3(0.2126,0.7152,0.0722));
        c=mix(vec3(l),c,1.10);
        c+=uShadow*0.10*(1.0-smoothstep(0.0,0.35,l));
        vec2 q=vUv-0.5; c*=1.0-uVig*smoothstep(0.22,0.80,dot(q,q)*1.9);
        // dither: hides the banding of dark gradients on 8-bit screens
        c+=(hash(vUv*917.0+fract(uTime))-0.5)*(1.6/255.0);
        gl_FragColor=vec4(c,1.0);
      }`,
  });
  return pass;
}

export { MM };
