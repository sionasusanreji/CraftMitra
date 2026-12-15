import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Eye,
  EyeOff,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ThreeDConfig, ThreeDMotif } from '../types/craftmitra';
import { buildAssemblyFromSpec } from '../utils/craft3DAssemblyBuilder';

export type StudioLightingPreset = 'golden_hour' | 'gallery_spotlight' | 'soft_daylight';

interface Craft3DViewerProps {
  config: ThreeDConfig;
  title?: string;
  heightClass?: string;
  showLightingPresets?: boolean;
  defaultLightingPreset?: StudioLightingPreset;
  onLampGlowChange?: (enabled: boolean) => void;
}

function normalizeMotifKey(motif: ThreeDMotif): string {
  switch (motif) {
    case 'floral':
      return 'madhubani';
    case 'geometric':
      return 'jaipuri';
    case 'tribal':
      return 'warli';
    case 'wave':
      return 'kalamkari';
    default:
      return motif;
  }
}

function normalizeUVsToUnitBox(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const uv = geometry.attributes.uv;
  const pos = geometry.attributes.position;
  if (!box || !uv || !pos) return;

  const sizeX = Math.max(0.001, box.max.x - box.min.x);
  const sizeY = Math.max(0.001, box.max.y - box.min.y);
  for (let i = 0; i < pos.count; i += 1) {
    const u = (pos.getX(i) - box.min.x) / sizeX;
    const v = (pos.getY(i) - box.min.y) / sizeY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function createProceduralMotifTexture(
  config: ThreeDConfig,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseHex = config.primaryHex || '#FAF6F0';
  const accentHex = config.accentHex || '#B8860B';
  const secondaryHex = config.secondaryHex || accentHex;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tactile surface texture based on surfaceFinish / materialType
  const finish = config.surfaceFinish;
  if (finish === 'raw_handloom') {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 6) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(35,31,32,0.06)';
    for (let i = 0; i < 512; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
    }
  } else if (finish === 'hammered_brass' || config.materialType === 'brass') {
    for (let i = 0; i < 900; i += 1) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      const r = 4 + (i % 5);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,220,0.09)' : 'rgba(40,25,5,0.07)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (finish === 'polished_rosewood') {
    ctx.strokeStyle = 'rgba(30,14,6,0.12)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 10) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const wy = y + Math.sin(x * 0.02 + y * 0.04) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 1600; i += 1) {
      const x = (i * 73) % 512;
      const y = (i * 137) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(24,23,21,0.04)';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const motifKey = normalizeMotifKey(config.patternMotif);

  if (motifKey !== 'none') {
    // Artisan top & bottom framing bands
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 28, 512, 12);
    ctx.fillRect(0, 472, 512, 12);
    ctx.strokeStyle = secondaryHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(512, 50);
    ctx.moveTo(0, 462);
    ctx.lineTo(512, 462);
    ctx.stroke();
  }

  if (motifKey === 'warli') {
    // Warli tribal figures + sun & chevron triangles
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = accentHex;
    ctx.lineWidth = 3.5;
    for (let x = 64; x < 512; x += 128) {
      for (let y = 148; y <= 368; y += 140) {
        // Upper & lower triangles (hour-glass torso)
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 20, y - 28);
        ctx.lineTo(x + 20, y - 28);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 22, y + 30);
        ctx.lineTo(x + 22, y + 30);
        ctx.closePath();
        ctx.fill();

        // Head & limbs
        ctx.beginPath();
        ctx.arc(x, y - 40, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - 18, y - 24);
        ctx.lineTo(x - 32, y - 40);
        ctx.moveTo(x + 18, y - 24);
        ctx.lineTo(x + 32, y - 40);
        ctx.moveTo(x - 12, y + 30);
        ctx.lineTo(x - 16, y + 52);
        ctx.moveTo(x + 12, y + 30);
        ctx.lineTo(x + 16, y + 52);
        ctx.stroke();
      }
    }
    // Zigzag tribal divider
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const zy = 256 + (x % 64 === 0 ? -12 : 12);
      if (x === 0) ctx.moveTo(x, zy);
      else ctx.lineTo(x, zy);
    }
    ctx.stroke();
  } else if (motifKey === 'madhubani') {
    // Double-line Kachni floral lotus & leaves
    for (let x = 64; x < 512; x += 128) {
      for (let y = 148; y <= 372; y += 116) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3;
        for (let p = 0; p < 8; p += 1) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.ellipse(0, 24, 9, 18, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = accentHex;
          ctx.beginPath();
          ctx.arc(0, 26, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = accentHex;
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (motifKey === 'jaipuri') {
    // Jaipuri Sanganeri diamond lattice + rosette centers
    for (let x = 42; x < 512; x += 85) {
      for (let y = 110; y < 420; y += 85) {
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y - 34);
        ctx.lineTo(x + 34, y);
        ctx.lineTo(x, y + 34);
        ctx.lineTo(x - 34, y);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = accentHex;
        for (let k = 0; k < 4; k += 1) {
          const ang = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.ellipse(
            x + Math.cos(ang) * 11,
            y + Math.sin(ang) * 11,
            5,
            9,
            ang,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
  } else if (motifKey === 'paisley') {
    // Flowing Kairi (Paisley) teardrops with scalloped dots
    for (let x = 72; x < 512; x += 128) {
      for (let y = 148; y <= 372; y += 116) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.3);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.bezierCurveTo(32, -26, 36, 18, 8, 34);
        ctx.bezierCurveTo(-18, 46, -34, 16, -20, -4);
        ctx.bezierCurveTo(-10, -18, 8, -22, 0, -34);
        ctx.stroke();

        ctx.fillStyle = accentHex;
        ctx.beginPath();
        ctx.arc(0, 8, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(16, -22, 3, 0, Math.PI * 2);
        ctx.arc(-18, 28, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (motifKey === 'kalamkari') {
    // Tree-of-life Kalamkari creeping vines & blossoms
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = accentHex;
    ctx.lineWidth = 3.5;
    for (let x = 64; x < 512; x += 128) {
      ctx.beginPath();
      for (let y = 70; y <= 442; y += 16) {
        const vx = x + Math.sin(y * 0.035) * 22;
        if (y === 70) ctx.moveTo(vx, y);
        else ctx.lineTo(vx, y);
      }
      ctx.stroke();

      for (let y = 110; y <= 410; y += 75) {
        const vx = x + Math.sin(y * 0.035) * 22;
        ctx.beginPath();
        ctx.ellipse(vx + 18, y - 6, 14, 6, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx - 18, y + 14, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (motifKey === 'gond') {
    // Gond dots, parallel fine lines & rhythmic curves
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = accentHex;
    for (let y = 100; y <= 420; y += 80) {
      for (let x = 48; x < 512; x += 96) {
        ctx.lineWidth = 2.5;
        for (let r = 12; r <= 30; r += 9) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI);
          ctx.stroke();
        }
        for (let d = -24; d <= 24; d += 12) {
          ctx.beginPath();
          ctx.arc(x + d, y - 14, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (motifKey === 'ikat') {
    // Feathered Ikat stepped warp-resist chevrons
    ctx.fillStyle = accentHex;
    for (let y = 84; y < 430; y += 56) {
      for (let x = 0; x < 512; x += 64) {
        for (let step = 0; step < 4; step += 1) {
          const w = 44 - step * 10;
          ctx.fillRect(x + (64 - w) / 2, y + step * 6, w, 4);
        }
      }
    }
  } else if (motifKey === 'mandala') {
    // Concentric geometric lotus mandala medallions
    for (let x = 128; x <= 384; x += 256) {
      for (let y = 160; y <= 360; y += 200) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = accentHex;
        ctx.fillStyle = accentHex;
        ctx.lineWidth = 2.8;
        [24, 48, 72].forEach((r) => {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        });
        for (let k = 0; k < 12; k += 1) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath();
          ctx.moveTo(0, -24);
          ctx.lineTo(8, -48);
          ctx.lineTo(0, -72);
          ctx.lineTo(-8, -48);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, -82, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  } else if (motifKey === 'temple') {
    // Traditional stepped Gopuram temple border triangles
    ctx.fillStyle = accentHex;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    for (let x = 0; x < 512; x += 64) {
      // Top temple spires pointing down
      ctx.beginPath();
      ctx.moveTo(x, 62);
      ctx.lineTo(x + 32, 138);
      ctx.lineTo(x + 64, 62);
      ctx.closePath();
      ctx.fill();

      // Bottom temple spires pointing up
      ctx.beginPath();
      ctx.moveTo(x, 450);
      ctx.lineTo(x + 32, 374);
      ctx.lineTo(x + 64, 450);
      ctx.closePath();
      ctx.fill();
    }
    // Sacred middle lotus dots
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 256, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, 256, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const density = THREE.MathUtils.clamp(config.patternDensity ?? 1.0, 0.5, 2.5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  if (config.shape === 'vase' || config.shape === 'lamp') {
    texture.repeat.set(density * 1.6, density);
  } else {
    texture.repeat.set(density, density);
  }
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function buildCompositeCraftModel(
  config: ThreeDConfig,
  texture: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  lampGlowActive: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const isMetal =
    config.materialType === 'brass' || config.surfaceFinish === 'hammered_brass';
  const isGlass = config.materialType === 'recycled_glass';
  const isGlazed =
    config.surfaceFinish === 'glazed_ceramic' || config.surfaceFinish === 'polished_rosewood';
  const isHandloom = config.surfaceFinish === 'raw_handloom';

  const roughness = THREE.MathUtils.clamp(config.finishRoughness, 0.08, 0.95);
  const metalness = THREE.MathUtils.clamp(
    config.finishMetalness ?? (isMetal ? 0.88 : 0.04),
    0,
    1,
  );

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: texture,
    color: new THREE.Color('#FFFFFF'),
    roughness,
    metalness,
    clearcoat: isGlazed ? 0.92 : isHandloom ? 0 : 0.22,
    clearcoatRoughness: 0.12,
    sheen: isHandloom ? 0.8 : 0,
    sheenRoughness: 0.75,
    transmission: isGlass && !isSoftwareGl ? 0.6 : 0,
    transparent: isGlass && isSoftwareGl,
    opacity: isGlass && isSoftwareGl ? 0.84 : 1,
    ior: 1.52,
    thickness: 0.6,
    anisotropy: isMetal ? 0.75 : 0,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accentHex || '#B8860B'),
    roughness: isMetal ? 0.22 : Math.min(0.85, roughness + 0.22),
    metalness: isMetal || config.materialType === 'recycled_glass' ? 0.84 : 0.16,
  });

  const darkFootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.secondaryHex || config.accentHex || '#5C3A21'),
    roughness: Math.min(0.92, roughness + 0.3),
    metalness: isMetal ? 0.65 : 0.1,
  });

  const h = config.heightScale || 1;
  const w = config.widthScale || 1;

  if (config.assemblySpec && config.assemblySpec.parts.length > 0) {
    const emissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFF3C4'),
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: lampGlowActive ? 1.8 : 0.2,
      roughness: 0.25,
    });
    const assemblyGroup = buildAssemblyFromSpec(
      config.assemblySpec,
      {
        primary: bodyMat,
        secondary: darkFootMat,
        accent: trimMat,
        trim: trimMat,
        emissive: emissiveMat,
      },
      { heightScale: h, widthScale: w },
    );
    group.add(assemblyGroup);
    return group;
  }

  if (config.shape === 'vase') {
    // 1. Foot ring
    const footGeo = new THREE.CylinderGeometry(0.46 * w, 0.52 * w, 0.14, 36);
    const foot = new THREE.Mesh(footGeo, darkFootMat);
    foot.position.y = 0.07;
    foot.castShadow = true;
    group.add(foot);

    // 2. Curved LatheGeometry vessel body
    const pts = [
      new THREE.Vector2(0.42 * w, 0.14),
      new THREE.Vector2(0.74 * w, 0.52 * h),
      new THREE.Vector2(0.82 * w, 1.02 * h),
      new THREE.Vector2(0.56 * w, 1.52 * h),
      new THREE.Vector2(0.32 * w, 1.88 * h),
      new THREE.Vector2(0.38 * w, 2.15 * h),
    ];
    const bodyGeo = new THREE.LatheGeometry(pts, 48);
    bodyGeo.computeVertexNormals();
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
    // 1. Carved LatheGeometry base
    const basePts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.64 * w, 0),
      new THREE.Vector2(0.6 * w, 0.14),
      new THREE.Vector2(0.44 * w, 0.24),
      new THREE.Vector2(0.32 * w, 0.42),
      new THREE.Vector2(0.14 * w, 0.55),
    ];
    const baseGeo = new THREE.LatheGeometry(basePts, 36);
    const base = new THREE.Mesh(baseGeo, trimMat);
    base.castShadow = true;
    group.add(base);

    // 2. Central carved stem
    const stemGeo = new THREE.CylinderGeometry(0.075, 0.11, 0.85 * h, 24);
    const stem = new THREE.Mesh(stemGeo, trimMat);
    stem.position.y = 0.45 + (0.85 * h) / 2;
    stem.castShadow = true;
    group.add(stem);

    // 3. Glowing lampshade (LatheGeometry)
    const shadeMat = bodyMat.clone();
    if (lampGlowActive) {
      shadeMat.emissive = new THREE.Color('#FF9F38');
      shadeMat.emissiveMap = texture;
      shadeMat.emissiveIntensity = 0.48;
    }
    const shadePts = [
      new THREE.Vector2(0.92 * w, 1.05 * h),
      new THREE.Vector2(0.8 * w, 1.48 * h),
      new THREE.Vector2(0.54 * w, 1.92 * h),
      new THREE.Vector2(0.36 * w, 2.08 * h),
    ];
    const shadeGeo = new THREE.LatheGeometry(shadePts, 44);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.castShadow = true;
    group.add(shade);

    // Shade top & bottom trim rings
    const lowerShadeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92 * w, 0.032, 14, 44),
      trimMat,
    );
    lowerShadeRing.rotation.x = Math.PI / 2;
    lowerShadeRing.position.y = 1.05 * h;
    group.add(lowerShadeRing);

    const upperShadeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.36 * w, 0.032, 14, 44),
      trimMat,
    );
    upperShadeRing.rotation.x = Math.PI / 2;
    upperShadeRing.position.y = 2.08 * h;
    group.add(upperShadeRing);

    // 4. Internal warm bulb + toggleable PointLight
    const bulbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(lampGlowActive ? '#FFF3C4' : '#9B9284'),
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: lampGlowActive ? 2.2 : 0,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), bulbMat);
    bulb.position.y = 1.45 * h;
    group.add(bulb);

    if (lampGlowActive) {
      const lanternGlow = new THREE.PointLight('#FFB347', 3.2, 6.5, 1.8);
      lanternGlow.position.set(0, 1.45 * h, 0);
      group.add(lanternGlow);
    }

    // 5. Finial cap
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 20), trimMat);
    finial.position.y = 2.18 * h;
    finial.castShadow = true;
    group.add(finial);
  } else if (config.shape === 'sculpture') {
    // 1. Stepped Heritage Pedestal
    const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * w, 0.18, 1.12 * w), darkFootMat);
    plinth1.position.y = 0.09;
    plinth1.castShadow = true;
    group.add(plinth1);

    const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.24 * w, 0.14, 0.9 * w), trimMat);
    plinth2.position.y = 0.25;
    plinth2.castShadow = true;
    group.add(plinth2);

    // 2. Sculptural centerpiece body (curved LatheGeometry pillar/idol)
    const idolPts = [
      new THREE.Vector2(0.01, 0.32),
      new THREE.Vector2(0.46 * w, 0.34),
      new THREE.Vector2(0.56 * w, 0.72 * h),
      new THREE.Vector2(0.44 * w, 1.16 * h),
      new THREE.Vector2(0.5 * w, 1.38 * h),
      new THREE.Vector2(0.28 * w, 1.56 * h),
      new THREE.Vector2(0.01, 1.62 * h),
    ];
    const idolGeo = new THREE.LatheGeometry(idolPts, 36);
    const idol = new THREE.Mesh(idolGeo, bodyMat);
    idol.castShadow = true;
    group.add(idol);

    // 3. Sculpted Crest Head
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.32 * w, 28, 28), bodyMat);
    crest.position.y = 0.32 + 1.46 * h;
    crest.castShadow = true;
    group.add(crest);

    // 4. Sweeping Curved Horns / Arch (TubeGeometry)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62 * w, 0.32 + 1.72 * h, 0),
      new THREE.Vector3(-0.34 * w, 0.32 + 1.44 * h, 0),
      new THREE.Vector3(0, 0.32 + 1.38 * h, 0),
      new THREE.Vector3(0.34 * w, 0.32 + 1.44 * h, 0),
      new THREE.Vector3(0.62 * w, 0.32 + 1.72 * h, 0),
    ]);
    const hornsGeo = new THREE.TubeGeometry(archCurve, 36, 0.055 * w, 12, false);
    const horns = new THREE.Mesh(hornsGeo, trimMat);
    horns.castShadow = true;
    group.add(horns);

    // 5. Ceremonial Halo Ring behind figure
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.76 * w, 0.055, 16, 48), trimMat);
    halo.position.set(0, 0.32 + 1.32 * h, -0.14);
    halo.castShadow = true;
    group.add(halo);

    // 6. Ornamental Shoulder Collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36 * w, 0.045, 12, 32), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.32 + 1.18 * h;
    group.add(collar);
  } else if (config.shape === 'tote') {
    // 1. ExtrudeGeometry 3D Tote Body with rounded corners & normalized UVs
    const halfW = 0.68 * w;
    const bodyH = 1.32 * h;
    const r = 0.1;
    const bagShape = new THREE.Shape();
    bagShape.moveTo(-halfW + r, 0);
    bagShape.lineTo(halfW - r, 0);
    bagShape.quadraticCurveTo(halfW, 0, halfW, r);
    bagShape.lineTo(halfW + 0.06 * w, bodyH - r);
    bagShape.quadraticCurveTo(halfW + 0.06 * w, bodyH, halfW - r + 0.06 * w, bodyH);
    bagShape.lineTo(-halfW + r - 0.06 * w, bodyH);
    bagShape.quadraticCurveTo(-halfW - 0.06 * w, bodyH, -halfW - 0.06 * w, bodyH - r);
    bagShape.lineTo(-halfW, r);
    bagShape.quadraticCurveTo(-halfW, 0, -halfW + r, 0);

    const bagGeo = new THREE.ExtrudeGeometry(bagShape, {
      steps: 1,
      depth: 0.46 * w,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    bagGeo.translate(0, 0.16, -0.23 * w);
    normalizeUVsToUnitBox(bagGeo);

    const bagBody = new THREE.Mesh(bagGeo, bodyMat);
    bagBody.castShadow = true;
    bagBody.receiveShadow = true;
    group.add(bagBody);

    // 2. Reinforced Gusset Base
    const gusset = new THREE.Mesh(
      new THREE.BoxGeometry(1.44 * w, 0.2, 0.56 * w),
      darkFootMat,
    );
    gusset.position.y = 0.1;
    gusset.castShadow = true;
    group.add(gusset);

    // 3. Front Stitched Artisan Pocket
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.84 * w, 0.62 * h, 0.07),
      trimMat,
    );
    pocket.position.set(0, 0.16 + 0.48 * h, 0.27 * w + 0.02);
    pocket.castShadow = true;
    group.add(pocket);

    // 4. Twin Curved Shoulder Handles (TubeGeometry via CatmullRomCurve3)
    const buildHandle = (zPos: number) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36 * w, 0.16 + bodyH - 0.05, zPos),
        new THREE.Vector3(-0.34 * w, 0.16 + bodyH + 0.42, zPos),
        new THREE.Vector3(0, 0.16 + bodyH + 0.56, zPos),
        new THREE.Vector3(0.34 * w, 0.16 + bodyH + 0.42, zPos),
        new THREE.Vector3(0.36 * w, 0.16 + bodyH - 0.05, zPos),
      ]);
      const strapGeo = new THREE.TubeGeometry(curve, 32, 0.045, 12, false);
      const strap = new THREE.Mesh(strapGeo, trimMat);
      strap.castShadow = true;
      return strap;
    };

    group.add(buildHandle(0.18 * w));
    group.add(buildHandle(-0.18 * w));

    // 5. Brass Strap Rivets
    const rivetGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14);
    rivetGeo.rotateX(Math.PI / 2);
    [
      [-0.36 * w, 0.25 * w],
      [0.36 * w, 0.25 * w],
      [-0.36 * w, -0.25 * w],
      [0.36 * w, -0.25 * w],
    ].forEach(([rx, rz]) => {
      const rivet = new THREE.Mesh(rivetGeo, darkFootMat);
      rivet.position.set(rx, 0.16 + bodyH - 0.08, rz);
      group.add(rivet);
    });
  } else if (config.shape === 'textile') {
    // 1. Solid 3D Woven Rug Slab (BoxGeometry, 0.06 thickness) lifted cleanly above the pedestal
    //    Pedestal top is y = 0.00 and contact shadow is y = 0.005; slab sits at y = 0.08 (bottom at 0.05)
    //    so there is zero coplanar overlap or Z-fighting during orbit rotation.
    const slabW = 2.06 * w;
    const slabH = 0.06;
    const slabD = 1.3 * h;
    const rugY = 0.08;

    const rugGeo = new THREE.BoxGeometry(slabW, slabH, slabD);
    const rugBody = new THREE.Mesh(rugGeo, bodyMat);
    rugBody.position.set(0, rugY, 0);
    rugBody.castShadow = true;
    rugBody.receiveShadow = true;
    group.add(rugBody);

    // 2. Non-overlapping Selvedge Edge Rails (strictly outside slab bounds — zero coplanar intersection)
    const railThickness = 0.048;
    const railHeight = 0.064;

    const longRailGeo = new THREE.BoxGeometry(slabW, railHeight, railThickness);
    const frontRail = new THREE.Mesh(longRailGeo, trimMat);
    frontRail.position.set(0, rugY, slabD / 2 + railThickness / 2);
    frontRail.castShadow = true;
    frontRail.receiveShadow = true;
    group.add(frontRail);

    const backRail = frontRail.clone();
    backRail.position.z = -(slabD / 2 + railThickness / 2);
    group.add(backRail);

    const endRailGeo = new THREE.BoxGeometry(
      railThickness,
      railHeight,
      slabD + railThickness * 2,
    );
    const leftEndRail = new THREE.Mesh(endRailGeo, trimMat);
    leftEndRail.position.set(-(slabW / 2 + railThickness / 2), rugY, 0);
    leftEndRail.castShadow = true;
    leftEndRail.receiveShadow = true;
    group.add(leftEndRail);

    const rightEndRail = leftEndRail.clone();
    rightEndRail.position.x = slabW / 2 + railThickness / 2;
    group.add(rightEndRail);

    // 3. Hand-knotted Fringe Tassels neatly attached outside the two short ends
    const tasselLength = 0.18;
    const tasselX = slabW / 2 + railThickness + tasselLength / 2;
    const tasselGeo = new THREE.CylinderGeometry(0.016, 0.013, tasselLength, 10);
    tasselGeo.rotateZ(Math.PI / 2);

    for (let i = -5; i <= 5; i += 1) {
      const zOffset = i * 0.112 * h;
      const tasselL = new THREE.Mesh(tasselGeo, darkFootMat);
      tasselL.position.set(-tasselX, rugY, zOffset);
      tasselL.castShadow = true;
      group.add(tasselL);

      const tasselR = tasselL.clone();
      tasselR.position.x = tasselX;
      group.add(tasselR);
    }
  } else if (config.shape === 'bowl') {
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55 * w, 0.48 * w, 0.18, 40),
      darkFootMat,
    );
    foot.position.y = 0.09;
    foot.castShadow = true;
    group.add(foot);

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

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.12 * w, 0.04, 16, 48),
      trimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.03 * h;
    group.add(rim);
  } else if (config.shape === 'organizer') {
    const baseTray = new THREE.Mesh(
      new THREE.BoxGeometry(1.75 * w, 0.16, 1.05 * w),
      darkFootMat,
    );
    baseTray.position.y = 0.08;
    baseTray.castShadow = true;
    group.add(baseTray);

    const tallBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.58 * w, 1.15 * h, 0.85 * w),
      bodyMat,
    );
    tallBox.position.set(-0.5 * w, 0.16 + (1.15 * h) / 2, -0.02);
    tallBox.castShadow = true;
    group.add(tallBox);

    const midBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.54 * w, 0.68 * h, 0.85 * w),
      bodyMat,
    );
    midBox.position.set(0.08 * w, 0.16 + (0.68 * h) / 2, -0.02);
    midBox.castShadow = true;
    group.add(midBox);

    const rightBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46 * w, 0.44 * h, 0.85 * w),
      trimMat,
    );
    rightBox.position.set(0.58 * w, 0.16 + (0.44 * h) / 2, -0.02);
    rightBox.castShadow = true;
    group.add(rightBox);
  } else if (config.shape === 'canvas') {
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

    const frameBack = new THREE.Mesh(
      new THREE.BoxGeometry(1.75 * w, 1.35 * h, 0.1),
      trimMat,
    );
    frameBack.castShadow = true;
    artGroup.add(frameBack);

    const canvasFace = new THREE.Mesh(
      new THREE.BoxGeometry(1.48 * w, 1.08 * h, 0.13),
      bodyMat,
    );
    canvasFace.castShadow = true;
    artGroup.add(canvasFace);

    group.add(artGroup);
  } else {
    // 'plate' / Wall Medallion or 'concept'
    const easel = new THREE.Mesh(new THREE.BoxGeometry(0.9 * w, 0.14, 0.52), darkFootMat);
    easel.position.y = 0.07;
    easel.castShadow = true;
    group.add(easel);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08 * w, 1.08 * w, 0.14, 48),
      bodyMat,
    );
    disc.rotation.x = Math.PI / 2 - 0.16;
    disc.position.y = 1.15 * h;
    disc.castShadow = true;
    group.add(disc);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.08 * w, 0.055, 16, 48), trimMat);
    bezel.rotation.x = -0.16;
    bezel.position.y = 1.15 * h;
    bezel.castShadow = true;
    group.add(bezel);
  }

  return group;
}

const LIGHTING_PRESET_LABELS: Record<StudioLightingPreset, string> = {
  golden_hour: 'Warm Golden Hour',
  gallery_spotlight: 'Gallery Spotlight',
  soft_daylight: 'Soft Daylight',
};

export const Craft3DViewer: React.FC<Craft3DViewerProps> = ({
  config,
  title,
  heightClass = 'h-[440px]',
  showLightingPresets = true,
  defaultLightingPreset = 'soft_daylight',
  onLampGlowChange,
}) => {
  const { t } = useTranslation();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [lightingPreset, setLightingPreset] =
    useState<StudioLightingPreset>(defaultLightingPreset);
  const [lampGlow, setLampGlow] = useState<boolean>(config.lampGlowEnabled ?? true);
  const [hudOpen, setHudOpen] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const lightingRef = useRef(lightingPreset);
  lightingRef.current = lightingPreset;

  const lampGlowRef = useRef(lampGlow);
  lampGlowRef.current = lampGlow;

  const configRef = useRef(config);
  configRef.current = config;

  const sceneApiRef = useRef<{
    rebuildModel: (cfg: ThreeDConfig, glow: boolean) => void;
    updateLighting: (preset: StudioLightingPreset) => void;
    zoomBy: (factor: number) => void;
    resetCamera: () => void;
    setAutoRotate: (v: boolean) => void;
  } | null>(null);

  useEffect(() => {
    if (typeof config.lampGlowEnabled === 'boolean') {
      setLampGlow(config.lampGlowEnabled);
    }
  }, [config.lampGlowEnabled]);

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
    scene.background = new THREE.Color('#F7F2E8');
    scene.fog = new THREE.Fog('#F7F2E8', 8, 18);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(2.85, 2.2, 3.25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.minDistance = 1.8;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.4;
    controls.update();

    // 3-point warm/cool studio rig + gallery spotlight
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

    const gallerySpot = new THREE.SpotLight(0xffe8c2, 0, 14, Math.PI / 5, 0.55, 1.5);
    gallerySpot.position.set(0.6, 5.2, 1.8);
    gallerySpot.target.position.set(0, 0.9, 0);
    scene.add(gallerySpot.target);
    scene.add(gallerySpot);

    // Studio Pedestal & contact shadow grounding
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.68, 0.18, 48),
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
      new THREE.PlaneGeometry(2.5, 2.5),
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
    let lastGeometrySignature = '';
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const fitCameraToGroup = (grp: THREE.Group | null) => {
      if (!grp) return;
      const box = new THREE.Box3().setFromObject(grp);
      if (box.isEmpty()) return;

      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(0.6, camera.aspect));

      const distForHeight = (size.y * 0.56) / Math.tan(vFovRad / 2);
      const horizSpan = Math.max(size.x, size.z, 1.2);
      const distForWidth = (horizSpan * 0.6) / Math.tan(hFovRad / 2);
      const distance = THREE.MathUtils.clamp(
        Math.max(distForHeight, distForWidth, 2.6) * 1.28,
        2.6,
        6.2,
      );

      // Slightly lower target offset lifts the model clear of the bottom control dock
      // while leaving generous headroom at the top of the canvas.
      const targetY = Math.max(0.45, center.y - size.y * 0.08);
      controls.target.set(center.x, targetY, center.z);
      const dir = new THREE.Vector3(2.85, 1.35, 3.25).normalize();
      camera.position.copy(controls.target).addScaledVector(dir, distance);
      controls.update();
    };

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

    const rebuildModel = (cfg: ThreeDConfig, glow: boolean) => {
      disposeGroup(activeGroup);
      if (activeTexture) activeTexture.dispose();
      activeTexture = createProceduralMotifTexture(cfg, maxAnisotropy);
      activeGroup = buildCompositeCraftModel(cfg, activeTexture, isSoftwareGl, glow);
      scene.add(activeGroup);

      const geomSig = `${cfg.shape}|${cfg.heightScale}|${cfg.widthScale}|${cfg.assemblySpec ? JSON.stringify(cfg.assemblySpec.parts.map((p) => [p.id, p.primitive, p.scale, p.dimensions])) : ''}`;
      if (geomSig !== lastGeometrySignature) {
        lastGeometrySignature = geomSig;
        fitCameraToGroup(activeGroup);
      }
      requestRender();
    };

    const updateLighting = (preset: StudioLightingPreset) => {
      if (preset === 'golden_hour') {
        scene.background = new THREE.Color('#EDD9BD');
        scene.fog = new THREE.Fog('#EDD9BD', 8, 18);
        keyLight.color.setHex(0xffc978);
        keyLight.intensity = 2.25;
        hemiLight.color.setHex(0xffe7c4);
        hemiLight.groundColor.setHex(0x9a7554);
        hemiLight.intensity = 0.78;
        rimLight.color.setHex(0xffb470);
        rimLight.intensity = 0.85;
        gallerySpot.intensity = 0;
      } else if (preset === 'gallery_spotlight') {
        scene.background = new THREE.Color('#D5C7B2');
        scene.fog = new THREE.Fog('#D5C7B2', 8, 18);
        keyLight.color.setHex(0xffeed6);
        keyLight.intensity = 1.15;
        hemiLight.color.setHex(0xebe7df);
        hemiLight.groundColor.setHex(0x7c6f60);
        hemiLight.intensity = 0.45;
        rimLight.color.setHex(0xc8d8ff);
        rimLight.intensity = 0.95;
        gallerySpot.intensity = 5.4;
      } else {
        // soft_daylight
        scene.background = new THREE.Color('#F7F2E8');
        scene.fog = new THREE.Fog('#F7F2E8', 8, 18);
        keyLight.color.setHex(0xfff4e4);
        keyLight.intensity = 1.85;
        hemiLight.color.setHex(0xf6f8fc);
        hemiLight.groundColor.setHex(0xc7bba8);
        hemiLight.intensity = 0.92;
        rimLight.color.setHex(0xcfe0ff);
        rimLight.intensity = 0.72;
        gallerySpot.intensity = 0;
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
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      fitCameraToGroup(activeGroup);
      requestRender();
    };
    window.addEventListener('resize', onResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);

    sceneApiRef.current = {
      rebuildModel,
      updateLighting,
      zoomBy: (factor: number) => {
        const offset = camera.position.clone().sub(controls.target);
        const nextDist = THREE.MathUtils.clamp(
          offset.length() * factor,
          controls.minDistance,
          controls.maxDistance,
        );
        offset.setLength(nextDist);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        requestRender();
      },
      resetCamera: () => {
        if (activeGroup) {
          fitCameraToGroup(activeGroup);
        } else {
          camera.position.set(2.85, 2.2, 3.25);
          controls.target.set(0, 1.0, 0);
          controls.update();
        }
        requestRender();
      },
      setAutoRotate: (v: boolean) => {
        controls.autoRotate = !isSoftwareGl && v;
        requestRender();
      },
    };

    rebuildModel(configRef.current, lampGlowRef.current);
    updateLighting(lightingRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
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
    sceneApiRef.current?.rebuildModel(config, lampGlow);
  }, [config, lampGlow]);

  useEffect(() => {
    sceneApiRef.current?.updateLighting(lightingPreset);
  }, [lightingPreset]);

  useEffect(() => {
    sceneApiRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  const cycleLightingPreset = () => {
    setLightingPreset((prev) =>
      prev === 'soft_daylight'
        ? 'golden_hour'
        : prev === 'golden_hour'
          ? 'gallery_spotlight'
          : 'soft_daylight',
    );
  };

  return (
    <div
      className={`flex flex-col w-full ${heightClass} min-h-[420px] overflow-hidden rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8]`}
    >
      {/* Dedicated Non-Overlapping Viewer Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#E9DDC8] bg-[#FAF6F0] px-4 py-2.5">
        {title ? (
          <p className="text-xs font-semibold leading-snug text-[#3E342B] sm:text-sm">
            {title}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[#3E342B]">{t('viewer.interactiveTitleFallback')}</p>
        )}
        <p className="text-[11px] font-medium text-[#6C5E52]">
          {t('viewer.dragOrbitZoom')}
        </p>
      </div>

      {/* Isolated WebGL Mount Container + Bottom Control Dock */}
      <div className="relative flex-1 min-h-0 w-full">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {webglError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#E9DDC8] p-6 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              {t('viewer.webglUnavailable')}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#6C5E52]">
              {t('viewer.webglSavedNote', { shape: config.shape, material: config.materialType })}
            </p>
          </div>
        )}

        {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
        <div className="absolute bottom-3 left-1/2 z-10 flex w-[94%] max-w-[540px] -translate-x-1/2 flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#DFD3BF] bg-[#F7F2E8]/95 px-3 py-1 text-center text-xs font-medium text-[#3E342B] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#8B5E3C] sm:whitespace-nowrap"
        >
          {hudOpen ? <EyeOff className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
          <span>{hudOpen ? t('viewer.hideControls') : t('viewer.showControls')}</span>
        </button>

        {hudOpen && (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8]/95 px-2.5 py-2 shadow-sm">
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex max-w-full items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:whitespace-nowrap ${
                autoRotate
                  ? 'bg-[#8B5E3C] text-white'
                  : 'bg-[#E9DDC8] text-[#3E342B] hover:bg-[#DFD3BF]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span>{autoRotate ? t('viewer.autoSpin') : t('viewer.paused')}</span>
            </button>

            <button
              type="button"
              onClick={() => sceneApiRef.current?.zoomBy(0.84)}
              title={t('viewer.zoomIn')}
              aria-label={t('viewer.zoomIn')}
              className="inline-flex items-center justify-center rounded-md bg-[#E9DDC8] p-1.5 text-[#3E342B] transition-colors hover:bg-[#DFD3BF]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => sceneApiRef.current?.zoomBy(1.18)}
              title={t('viewer.zoomOut')}
              aria-label={t('viewer.zoomOut')}
              className="inline-flex items-center justify-center rounded-md bg-[#E9DDC8] p-1.5 text-[#3E342B] transition-colors hover:bg-[#DFD3BF]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>

            {showLightingPresets && (
              <button
                type="button"
                onClick={cycleLightingPreset}
                className="inline-flex max-w-full items-center gap-1 rounded-md bg-[#E9DDC8] px-2.5 py-1.5 text-xs font-medium text-[#3E342B] transition-colors hover:bg-[#DFD3BF] sm:whitespace-nowrap"
              >
                <Sun className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                <span>{t(`viewer.lighting.${lightingPreset}`, { defaultValue: LIGHTING_PRESET_LABELS[lightingPreset] })}</span>
              </button>
            )}

            {config.shape === 'lamp' && (
              <button
                type="button"
                onClick={() => {
                  const next = !lampGlow;
                  setLampGlow(next);
                  onLampGlowChange?.(next);
                }}
                className={`inline-flex max-w-full items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:whitespace-nowrap ${
                  lampGlow
                    ? 'bg-[#B8860B] text-white'
                    : 'bg-[#E9DDC8] text-[#3E342B] hover:bg-[#DFD3BF]'
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                <span>{lampGlow ? t('viewer.lampGlowOn') : t('viewer.lampGlowOff')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => sceneApiRef.current?.resetCamera()}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-[#E9DDC8] px-2.5 py-1.5 text-xs font-medium text-[#3E342B] transition-colors hover:bg-[#DFD3BF] sm:whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>{t('viewer.reset')}</span>
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
