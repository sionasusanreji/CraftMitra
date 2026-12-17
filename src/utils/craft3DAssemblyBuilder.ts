import * as THREE from 'three';
import type {
  ComponentSceneSpec,
  ThreeDMaterialSlot,
  ThreeDPartSpec,
} from '../types/craftmitra';

function normalizeGeometryUVs(geometry: THREE.BufferGeometry): void {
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

function createGeometryForPart(part: ThreeDPartSpec): THREE.BufferGeometry {
  const dims = Array.isArray(part.dimensions) ? part.dimensions : [];
  switch (part.primitive) {
    case 'lathe': {
      const rawPts =
        Array.isArray(part.profilePoints) && part.profilePoints.length >= 2
          ? part.profilePoints
          : [
              [0.35, 0],
              [0.62, 0.45],
              [0.52, 1.0],
              [0.34, 1.45],
            ];
      const vecs = rawPts.map(
        ([r, y]) => new THREE.Vector2(Math.max(0.001, Number(r) || 0.2), Number(y) || 0),
      );
      const geo = new THREE.LatheGeometry(vecs, 40);
      geo.computeVertexNormals();
      return geo;
    }
    case 'cylinder': {
      const rTop = Math.max(0.01, Number(dims[0] ?? 0.35));
      const rBot = Math.max(0.01, Number(dims[1] ?? rTop));
      const height = Math.max(0.02, Number(dims[2] ?? 0.8));
      return new THREE.CylinderGeometry(rTop, rBot, height, 32);
    }
    case 'cone': {
      const rTop = Math.max(0, Number(dims[0] ?? 0.02));
      const rBot = Math.max(0.02, Number(dims[1] ?? 0.45));
      const height = Math.max(0.02, Number(dims[2] ?? 0.7));
      return rTop > 0.01
        ? new THREE.CylinderGeometry(rTop, rBot, height, 32)
        : new THREE.ConeGeometry(rBot, height, 32);
    }
    case 'sphere': {
      const radius = Math.max(0.02, Number(dims[0] ?? 0.35));
      return new THREE.SphereGeometry(radius, 32, 24);
    }
    case 'torus': {
      const radius = Math.max(0.04, Number(dims[0] ?? 0.38));
      const tube = Math.max(0.01, Number(dims[1] ?? 0.06));
      return new THREE.TorusGeometry(radius, tube, 16, 40);
    }
    case 'tube': {
      const tubeRadius = Math.max(0.01, Number(dims[0] ?? 0.045));
      const pts =
        Array.isArray(part.curvePoints) && part.curvePoints.length >= 2
          ? part.curvePoints.map(
              ([x, y, z]) => new THREE.Vector3(Number(x) || 0, Number(y) || 0, Number(z) || 0),
            )
          : [
              new THREE.Vector3(-0.35, 0, 0),
              new THREE.Vector3(0, 0.35, 0),
              new THREE.Vector3(0.35, 0, 0),
            ];
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 28, tubeRadius, 12, false);
    }
    case 'rounded_box':
    case 'box':
    default: {
      const width = Math.max(0.02, Number(dims[0] ?? 0.7));
      const height = Math.max(0.02, Number(dims[1] ?? 0.5));
      const depth = Math.max(0.02, Number(dims[2] ?? 0.7));
      return new THREE.BoxGeometry(width, height, depth, 2, 2, 2);
    }
  }
}

/**
 * Builds a Three.js Group from a procedural ComponentSceneSpec assembly.
 */
export function buildAssemblyFromSpec(
  spec: ComponentSceneSpec,
  materials: Record<ThreeDMaterialSlot, THREE.Material>,
  scales: { heightScale: number; widthScale: number },
): THREE.Group {
  const root = new THREE.Group();
  const unitScale = typeof spec.unitScale === 'number' && spec.unitScale > 0 ? spec.unitScale : 1;
  const wScale = (scales.widthScale || 1) * unitScale;
  const hScale = (scales.heightScale || 1) * unitScale;

  for (const part of spec.parts ?? []) {
    if (!part) continue;
    const material = materials[part.materialSlot] ?? materials.primary;
    const baseGeo = createGeometryForPart(part);
    if (part.applyMotif) {
      normalizeGeometryUVs(baseGeo);
    }

    const pos = Array.isArray(part.position) ? part.position : [0, 0, 0];
    const rot = Array.isArray(part.rotation) ? part.rotation : [0, 0, 0];
    const scl = Array.isArray(part.scale) ? part.scale : [1, 1, 1];
    const repeatCount =
      typeof part.repeatRingCount === 'number' && part.repeatRingCount > 1
        ? Math.min(24, Math.floor(part.repeatRingCount))
        : 1;

    if (repeatCount > 1) {
      const ringRadius = Number(part.repeatRadius ?? 0.45);
      for (let i = 0; i < repeatCount; i += 1) {
        const angle = (i / repeatCount) * Math.PI * 2;
        const mesh = new THREE.Mesh(baseGeo, material);
        mesh.position.set(
          (Number(pos[0]) || 0) + Math.cos(angle) * ringRadius,
          Number(pos[1]) || 0,
          (Number(pos[2]) || 0) + Math.sin(angle) * ringRadius,
        );
        mesh.rotation.set(
          Number(rot[0]) || 0,
          (Number(rot[1]) || 0) - angle,
          Number(rot[2]) || 0,
        );
        mesh.scale.set(Number(scl[0]) || 1, Number(scl[1]) || 1, Number(scl[2]) || 1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        root.add(mesh);
      }
    } else {
      const mesh = new THREE.Mesh(baseGeo, material);
      mesh.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
      mesh.rotation.set(Number(rot[0]) || 0, Number(rot[1]) || 0, Number(rot[2]) || 0);
      mesh.scale.set(Number(scl[0]) || 1, Number(scl[1]) || 1, Number(scl[2]) || 1);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  root.scale.set(wScale, hScale, wScale);
  return root;
}
