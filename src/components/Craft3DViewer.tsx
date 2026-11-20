import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, RotateCcw, Sun, Moon, RefreshCw } from 'lucide-react';
import type { ThreeDConfig } from '../types/craftmitra';

interface Craft3DViewerProps {
  config: ThreeDConfig;
  title?: string;
  heightClass?: string;
}

function createProceduralMotifTexture(
  config: ThreeDConfig,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = config.primaryHex || '#F5F2EB';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle hand-crafted mineral grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(24,23,21,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Horizontal artisan bands
  ctx.fillStyle = config.secondaryHex || '#8B5E3C';
  ctx.fillRect(0, 44, 512, 16);
  ctx.fillRect(0, 452, 512, 16);

  ctx.strokeStyle = config.accentHex || '#8B5E3C';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(512, 74);
  ctx.moveTo(0, 438);
  ctx.lineTo(512, 438);
  ctx.stroke();

  if (config.patternMotif === 'floral') {
    for (let x = 48; x < 512; x += 96) {
      for (let y = 148; y <= 364; y += 108) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = config.secondaryHex;
        for (let p = 0; p < 6; p++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.ellipse(0, 18, 7, 15, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = config.accentHex;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (config.patternMotif === 'geometric') {
    for (let x = 32; x < 512; x += 64) {
      for (let y = 128; y < 400; y += 64) {
        ctx.strokeStyle = config.secondaryHex;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, y - 22);
        ctx.lineTo(x + 22, y);
        ctx.lineTo(x, y + 22);
        ctx.lineTo(x - 22, y);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = config.accentHex;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (config.patternMotif === 'tribal') {
    ctx.strokeStyle = config.secondaryHex;
    ctx.lineWidth = 4;
    for (let y = 120; y < 410; y += 44) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const yPos = y + (x % 64 === 0 ? -12 : 12);
        if (x === 0) ctx.moveTo(x, yPos);
        else ctx.lineTo(x, yPos);
      }
      ctx.stroke();
    }
    ctx.fillStyle = config.accentHex;
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 256, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Coastal Wave
    for (let y = 125; y <= 395; y += 45) {
      ctx.strokeStyle = y % 90 === 0 ? config.accentHex : config.secondaryHex;
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y + Math.sin((x / 512) * Math.PI * 6) * 14;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function buildCompositeCraftModel(
  config: ThreeDConfig,
  texture: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const isMetal = config.materialType === 'brass';
  const isGlass = config.materialType === 'recycled_glass';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: texture,
    color: new THREE.Color('#FFFFFF'),
    roughness: THREE.MathUtils.clamp(config.finishRoughness, 0.08, 0.9),
    metalness: isMetal ? 0.88 : 0.04,
    clearcoat: config.materialType === 'ceramic' || config.materialType === 'wood' ? 0.8 : 0.2,
    clearcoatRoughness: 0.14,
    transmission: isGlass && !isSoftwareGl ? 0.65 : 0,
    transparent: isGlass && isSoftwareGl,
    opacity: isGlass && isSoftwareGl ? 0.82 : 1,
    ior: 1.52,
    thickness: 0.6,
    anisotropy: isMetal ? 0.7 : 0,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accentHex || '#8B5E3C'),
    roughness: isMetal ? 0.22 : Math.min(0.85, config.finishRoughness + 0.28),
    metalness: isMetal || config.materialType === 'recycled_glass' ? 0.85 : 0.12,
  });

  const darkFootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.secondaryHex || '#8B5E3C'),
    roughness: Math.min(0.92, config.finishRoughness + 0.35),
    metalness: 0.08,
  });

  const h = config.heightScale || 1;
  const w = config.widthScale || 1;

  if (config.shape === 'vase') {
    // 1. Foot ring
    const footGeo = new THREE.CylinderGeometry(0.46 * w, 0.52 * w, 0.14, 36);
    const foot = new THREE.Mesh(footGeo, darkFootMat);
    foot.position.y = 0.07;
    foot.castShadow = true;
    group.add(foot);

    // 2. Lathe vessel body
    const pts = [
      new THREE.Vector2(0.42 * w, 0.14),
      new THREE.Vector2(0.74 * w, 0.52 * h),
      new THREE.Vector2(0.82 * w, 1.02 * h),
      new THREE.Vector2(0.56 * w, 1.52 * h),
      new THREE.Vector2(0.32 * w, 1.88 * h),
      new THREE.Vector2(0.38 * w, 2.15 * h),
    ];
    const bodyGeo = new THREE.LatheGeometry(pts, 48);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 3. Rim collar
    const rimGeo = new THREE.TorusGeometry(0.38 * w, 0.055, 16, 48);
    const rim = new THREE.Mesh(rimGeo, trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 2.15 * h;
    rim.castShadow = true;
    group.add(rim);

    // 4. Neck ornamental ring
    const collarGeo = new THREE.TorusGeometry(0.35 * w, 0.032, 12, 40);
    const collar = new THREE.Mesh(collarGeo, trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.84 * h;
    group.add(collar);
  } else if (config.shape === 'lamp') {
    // 1. Turned wooden/brass base plinth
    const baseGeo = new THREE.CylinderGeometry(0.54 * w, 0.62 * w, 0.18, 36);
    const base = new THREE.Mesh(baseGeo, trimMat);
    base.position.y = 0.09;
    base.castShadow = true;
    group.add(base);

    // 2. Central brass stem
    const stemGeo = new THREE.CylinderGeometry(0.07, 0.1, 1.15 * h, 24);
    const stem = new THREE.Mesh(stemGeo, trimMat);
    stem.position.y = 0.18 + (1.15 * h) / 2;
    stem.castShadow = true;
    group.add(stem);

    // 3. Bell/dome mosaic shade
    const shadePts = [
      new THREE.Vector2(0.88 * w, 1.05 * h),
      new THREE.Vector2(0.76 * w, 1.48 * h),
      new THREE.Vector2(0.45 * w, 1.92 * h),
      new THREE.Vector2(0.22 * w, 2.12 * h),
    ];
    const shadeGeo = new THREE.LatheGeometry(shadePts, 42);
    const shade = new THREE.Mesh(shadeGeo, bodyMat);
    shade.castShadow = true;
    group.add(shade);

    // 4. Warm emissive bulb core
    const bulbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFF0B8'),
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), bulbMat);
    bulb.position.y = 1.42 * h;
    group.add(bulb);

    // 5. Top cap finial
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24 * w, 0.24, 28), darkFootMat);
    finial.position.y = 2.22 * h;
    finial.castShadow = true;
    group.add(finial);
  } else if (config.shape === 'bowl') {
    // 1. Foot pedestal
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55 * w, 0.48 * w, 0.18, 40),
      darkFootMat,
    );
    foot.position.y = 0.09;
    foot.castShadow = true;
    group.add(foot);

    // 2. Wide hand-turned bowl
    const bowlPts = [
      new THREE.Vector2(0.45 * w, 0.18),
      new THREE.Vector2(0.92 * w, 0.48 * h),
      new THREE.Vector2(1.18 * w, 0.92 * h),
      new THREE.Vector2(1.12 * w, 1.05 * h),
      new THREE.Vector2(1.02 * w, 1.02 * h),
      new THREE.Vector2(0.72 * w, 0.56 * h),
      new THREE.Vector2(0.01, 0.34),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 48);
    const bowl = new THREE.Mesh(bowlGeo, bodyMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    group.add(bowl);

    // 3. Brass/lacquer rim band
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.12 * w, 0.04, 16, 48),
      trimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.03 * h;
    group.add(rim);
  } else if (config.shape === 'sculpture') {
    // 1. Stepped Heritage Plinth
    const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(1.4 * w, 0.18, 1.1 * w), darkFootMat);
    plinth1.position.y = 0.09;
    plinth1.castShadow = true;
    group.add(plinth1);

    const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.15 * w, 0.14, 0.88 * w), trimMat);
    plinth2.position.y = 0.25;
    plinth2.castShadow = true;
    group.add(plinth2);

    // 2. Sculpted Tribal / Architectural Torso
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46 * w, 0.54 * w, 1.1 * h, 24),
      bodyMat,
    );
    torso.position.y = 0.32 + (1.1 * h) / 2;
    torso.castShadow = true;
    group.add(torso);

    // 3. Coiled Halo / Crown Arch
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62 * w, 0.065, 16, 44), trimMat);
    halo.position.y = 0.32 + 1.15 * h;
    halo.castShadow = true;
    group.add(halo);

    // 4. Head / Crest Sphere
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.32 * w, 28, 28), bodyMat);
    crest.position.y = 0.32 + 1.15 * h;
    crest.castShadow = true;
    group.add(crest);

    // 5. Twin stylized side motifs
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.18 * w, 0.55 * h, 16), trimMat);
    wingL.position.set(-0.58 * w, 0.32 + 0.65 * h, 0);
    wingL.rotation.z = 0.35;
    group.add(wingL);

    const wingR = wingL.clone();
    wingR.position.x = 0.58 * w;
    wingR.rotation.z = -0.35;
    group.add(wingR);
  } else if (config.shape === 'tote') {
    // Structured handwoven / patchwork tote bag
    const gusset = new THREE.Mesh(
      new THREE.BoxGeometry(1.42 * w, 0.22, 0.62 * w),
      darkFootMat,
    );
    gusset.position.y = 0.11;
    gusset.castShadow = true;
    group.add(gusset);

    const bagBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.38 * w, 1.35 * h, 0.56 * w),
      bodyMat,
    );
    bagBody.position.y = 0.22 + (1.35 * h) / 2;
    bagBody.castShadow = true;
    bagBody.receiveShadow = true;
    group.add(bagBody);

    // Front stitched katran pocket
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.84 * w, 0.62 * h, 0.08),
      trimMat,
    );
    pocket.position.set(0, 0.22 + 0.45 * h, 0.28 * w + 0.03);
    pocket.castShadow = true;
    group.add(pocket);

    // Twin shoulder straps (front + back arched handles)
    const strapGeo = new THREE.TorusGeometry(0.36 * w, 0.045, 14, 36, Math.PI);
    const strapFront = new THREE.Mesh(strapGeo, darkFootMat);
    strapFront.position.set(0, 0.22 + 1.35 * h, 0.18 * w);
    strapFront.castShadow = true;
    group.add(strapFront);

    const strapBack = new THREE.Mesh(strapGeo, darkFootMat);
    strapBack.position.set(0, 0.22 + 1.35 * h, -0.18 * w);
    strapBack.castShadow = true;
    group.add(strapBack);
  } else if (config.shape === 'organizer') {
    // Hand-carved wooden desk organizer / box caddy
    const baseTray = new THREE.Mesh(
      new THREE.BoxGeometry(1.75 * w, 0.16, 1.05 * w),
      darkFootMat,
    );
    baseTray.position.y = 0.08;
    baseTray.castShadow = true;
    baseTray.receiveShadow = true;
    group.add(baseTray);

    // Left tall pen/tool caddy
    const tallBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.58 * w, 1.15 * h, 0.85 * w),
      bodyMat,
    );
    tallBox.position.set(-0.5 * w, 0.16 + (1.15 * h) / 2, -0.02);
    tallBox.castShadow = true;
    group.add(tallBox);

    // Center stepped stationery compartment
    const midBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.54 * w, 0.68 * h, 0.85 * w),
      bodyMat,
    );
    midBox.position.set(0.08 * w, 0.16 + (0.68 * h) / 2, -0.02);
    midBox.castShadow = true;
    group.add(midBox);

    // Right drawer / catchall box with brass knob
    const rightBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46 * w, 0.44 * h, 0.85 * w),
      trimMat,
    );
    rightBox.position.set(0.58 * w, 0.16 + (0.44 * h) / 2, -0.02);
    rightBox.castShadow = true;
    group.add(rightBox);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 18), darkFootMat);
    knob.position.set(0.58 * w, 0.16 + 0.22 * h, 0.43 * w);
    group.add(knob);
  } else if (config.shape === 'canvas') {
    // Framed painting / canvas artwork on tabletop studio easel
    const easelFoot = new THREE.Mesh(
      new THREE.BoxGeometry(1.1 * w, 0.12, 0.65),
      darkFootMat,
    );
    easelFoot.position.y = 0.06;
    easelFoot.castShadow = true;
    group.add(easelFoot);

    const artGroup = new THREE.Group();
    artGroup.position.set(0, 1.12 * h, 0);
    artGroup.rotation.x = -0.12;

    // Outer wooden/brass frame backing
    const frameBack = new THREE.Mesh(
      new THREE.BoxGeometry(1.75 * w, 1.35 * h, 0.1),
      trimMat,
    );
    frameBack.castShadow = true;
    artGroup.add(frameBack);

    // Inner painted canvas surface displaying live motif & pigments
    const canvasFace = new THREE.Mesh(
      new THREE.BoxGeometry(1.48 * w, 1.08 * h, 0.13),
      bodyMat,
    );
    canvasFace.castShadow = true;
    artGroup.add(canvasFace);

    group.add(artGroup);
  } else if (config.shape === 'concept') {
    // Generic custom craft concept display plinth + bespoke emblem
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78 * w, 0.88 * w, 0.2, 8),
      darkFootMat,
    );
    plinth.position.y = 0.1;
    plinth.castShadow = true;
    group.add(plinth);

    const prism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62 * w, 0.72 * w, 1.15 * h, 6),
      bodyMat,
    );
    prism.position.y = 0.2 + (1.15 * h) / 2;
    prism.castShadow = true;
    group.add(prism);

    const crownRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.45 * w, 0.06, 16, 40),
      trimMat,
    );
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 0.2 + 1.18 * h;
    group.add(crownRing);

    const crestOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 * w, 1), trimMat);
    crestOrb.position.y = 0.2 + 1.48 * h;
    crestOrb.castShadow = true;
    group.add(crestOrb);
  } else {
    // 'plate' / Wall Medallion & Framed Tapestry Disc on Stand
    // 1. Display easel feet
    const easel = new THREE.Mesh(new THREE.BoxGeometry(0.9 * w, 0.14, 0.52), darkFootMat);
    easel.position.y = 0.07;
    easel.castShadow = true;
    group.add(easel);

    // 2. Main carved disc
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08 * w, 1.08 * w, 0.14, 48),
      bodyMat,
    );
    disc.rotation.x = Math.PI / 2 - 0.16;
    disc.position.y = 1.15 * h;
    disc.castShadow = true;
    group.add(disc);

    // 3. Outer brass/carved bezel ring
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.08 * w, 0.055, 16, 48), trimMat);
    bezel.rotation.x = -0.16;
    bezel.position.y = 1.15 * h;
    bezel.castShadow = true;
    group.add(bezel);

    // 4. Center sunburst boss
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.2 * w, 24, 24), trimMat);
    boss.position.set(0, 1.15 * h, 0.09);
    group.add(boss);
  }

  return group;
}

export const Craft3DViewer: React.FC<Craft3DViewerProps> = ({
  config,
  title,
  heightClass = 'h-[440px]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [lightingMode, setLightingMode] = useState<'daylight' | 'gallery'>('daylight');
  const [hudOpen, setHudOpen] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const lightingRef = useRef(lightingMode);
  lightingRef.current = lightingMode;

  const sceneApiRef = useRef<{
    rebuildModel: (cfg: ThreeDConfig) => void;
    updateLighting: (mode: 'daylight' | 'gallery') => void;
    resetCamera: () => void;
    setAutoRotate: (v: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 440;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E9DDC8');
    scene.fog = new THREE.Fog('#E9DDC8', 8, 18);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(2.9, 2.25, 3.3);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.4;
    controls.update();

    // 3-point warm/cool studio rig
    const hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0xc7bba8, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dd, 1.85);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3;
    keyLight.shadow.camera.right = 3;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcfe0ff, 0.75);
    rimLight.position.set(-4, 4, -4);
    scene.add(rimLight);

    // Plinth & contact shadow grounding
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.65, 0.18, 48),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#E9DDC8'),
        roughness: 0.78,
        metalness: 0.02,
      }),
    );
    plinth.position.y = -0.09;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    grad.addColorStop(0, 'rgba(24,23,21,0.34)');
    grad.addColorStop(1, 'rgba(24,23,21,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
    const contactTex = new THREE.CanvasTexture(shadowCanvas);
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.005;
    scene.add(contactPlane);

    let activeGroup: THREE.Group | null = null;
    let activeTexture: THREE.CanvasTexture | null = null;
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const disposeGroup = (grp: THREE.Group | null) => {
      if (!grp) return;
      grp.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      scene.remove(grp);
    };

    const rebuildModel = (cfg: ThreeDConfig) => {
      disposeGroup(activeGroup);
      if (activeTexture) activeTexture.dispose();
      activeTexture = createProceduralMotifTexture(cfg, maxAnisotropy);
      activeGroup = buildCompositeCraftModel(cfg, activeTexture, isSoftwareGl);
      scene.add(activeGroup);
      requestRender();
    };

    const updateLighting = (mode: 'daylight' | 'gallery') => {
      if (mode === 'gallery') {
        scene.background = new THREE.Color('#DFD3BF');
        scene.fog = new THREE.Fog('#DFD3BF', 8, 18);
        keyLight.color.setHex(0xffd29d);
        keyLight.intensity = 2.0;
        hemiLight.intensity = 0.72;
      } else {
        scene.background = new THREE.Color('#F7F2E8');
        scene.fog = new THREE.Fog('#F7F2E8', 8, 18);
        keyLight.color.setHex(0xfff1dd);
        keyLight.intensity = 1.85;
        hemiLight.intensity = 0.9;
      }
      requestRender();
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isDisposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (isDisposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (isDisposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty || (!isSoftwareGl && autoRotateRef.current)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    sceneApiRef.current = {
      rebuildModel,
      updateLighting,
      resetCamera: () => {
        camera.position.set(2.9, 2.25, 3.3);
        controls.target.set(0, 1.0, 0);
        controls.update();
        requestRender();
      },
      setAutoRotate: (v: boolean) => {
        controls.autoRotate = !isSoftwareGl && v;
        requestRender();
      },
    };

    rebuildModel(config);
    updateLighting(lightingRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeGroup(activeGroup);
      if (activeTexture) activeTexture.dispose();
      contactTex.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.rebuildModel(config);
  }, [config]);

  useEffect(() => {
    sceneApiRef.current?.updateLighting(lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    sceneApiRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden rounded-xl border border-[#DFD3BF] bg-[#E9DDC8]`}>
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#E9DDC8] p-6 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            3D Preview Unavailable in This Browser Context
          </p>
          <p className="mt-1 max-w-sm text-sm text-[#6C5E52]">
            Your craft parameters ({config.shape}, {config.materialType}) remain saved for the artisan workshop.
          </p>
        </div>
      )}

      {/* Top-Left Minimal Spec Header (No pulsating dots, no backdrop-blur) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8]/95 px-3 py-2">
        <p className="text-xs font-medium text-[#6C5E52]">
          Interactive 3D Preview · Drag to rotate
        </p>
        {title && (
          <p className="text-sm font-semibold text-[#3E342B]">{title}</p>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, solid rgba surface) */}
      <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#DFD3BF] bg-[#F7F2E8]/95 px-3 py-1 text-xs font-medium text-[#3E342B] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#8B5E3C]"
        >
          {hudOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{hudOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        {hudOpen && (
          <div className="flex items-center gap-2 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8]/95 px-3 py-2 shadow-sm">
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                autoRotate
                  ? 'bg-[#8B5E3C] text-white'
                  : 'bg-[#E9DDC8] text-[#3E342B] hover:bg-[#DFD3BF]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{autoRotate ? 'Spinning' : 'Paused'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setLightingMode((m) => (m === 'daylight' ? 'gallery' : 'daylight'))
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#E9DDC8] px-3 py-1.5 text-xs font-medium text-[#3E342B] transition-colors hover:bg-[#DFD3BF]"
            >
              {lightingMode === 'daylight' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Daylight</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Warm Gallery</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => sceneApiRef.current?.resetCamera()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#E9DDC8] px-3 py-1.5 text-xs font-medium text-[#3E342B] transition-colors hover:bg-[#DFD3BF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset View</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
