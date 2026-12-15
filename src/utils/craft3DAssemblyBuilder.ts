import * as THREE from 'three';
import type {
  ComponentSceneSpec,
  ThreeDMaterialSlot,
  ThreeDPartSpec,
} from '../types/craftmitra';

export interface AssemblyMaterialPalette {
  primary: THREE.Material;
  secondary: THREE.Material;
  accent: THREE.Material;
  trim: THREE.Material;
  emissive?: THREE.Material;
}

function selectMaterial(
  slot: ThreeDMaterialSlot,
  palette: AssemblyMaterialPalette,
): THREE.Material {
  switch (slot) {
    case 'secondary':
      return palette.secondary;
    case 'accent':
      return palette.accent;
    case 'trim':
      return palette.trim;
    case 'emissive':
      return palette.emissive ?? palette.accent;
    case 'primary':
    default:
      return palette.primary;
  }
}

function createPartGeometry(part: ThreeDPartSpec): THREE.BufferGeometry | null {
  const dims = part.dimensions ?? [];

  switch (part.primitive) {
    case 'lathe': {
      if (!part.profilePoints || part.profilePoints.length < 2) return null;
      const pts = part.profilePoints.map(([r, y]) => new THREE.Vector2(r, y));
      const geo = new THREE.LatheGeometry(pts, 44);
      geo.computeVertexNormals();
      return geo;
    }
    case 'cylinder': {
      const rTop = dims[0] ?? 0.35;
      const rBot = dims[1] ?? rTop;
      const height = dims[2] ?? 0.8;
      return new THREE.CylinderGeometry(rTop, rBot, height, 36);
    }
    case 'cone': {
      const r = dims[0] ?? 0.4;
      const height = dims[1] ?? dims[2] ?? 0.8;
      return new THREE.ConeGeometry(r, height, 32);
    }
    case 'sphere': {
      const r = dims[0] ?? 0.35;
      return new THREE.SphereGeometry(r, 28, 24);
    }
    case 'torus': {
      const r = dims[0] ?? 0.45;
      const tube = dims[1] ?? 0.06;
      return new THREE.TorusGeometry(r, tube, 16, 44);
    }
    case 'tube': {
      if (!part.curvePoints || part.curvePoints.length < 2) return null;
      const vectors = part.curvePoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vectors);
      const radius = dims[0] ?? 0.045;
      return new THREE.TubeGeometry(curve, 32, radius, 12, false);
    }
    case 'rounded_box': {
      const w = dims[0] ?? 0.8;
      const h = dims[1] ?? 0.8;
      const d = dims[2] ?? 0.4;
      const radius = Math.min(w, h) * 0.12;
      const hw = w / 2;
      const hh = h / 2;
      const shape = new THREE.Shape();
      shape.moveTo(-hw + radius, -hh);
      shape.lineTo(hw - radius, -hh);
      shape.quadraticCurveTo(hw, -hh, hw, -hh + radius);
      shape.lineTo(hw, hh - radius);
      shape.quadraticCurveTo(hw, hh, hw - radius, hh);
      shape.lineTo(-hw + radius, hh);
      shape.quadraticCurveTo(-hw, hh, -hw, hh - radius);
      shape.lineTo(-hw, -hh + radius);
      shape.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

      const geo = new THREE.ExtrudeGeometry(shape, {
        steps: 1,
        depth: Math.max(0.04, d - 0.04),
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      geo.center();
      return geo;
    }
    case 'box':
    default: {
      const w = dims[0] ?? 0.8;
      const h = dims[1] ?? 0.8;
      const d = dims[2] ?? 0.8;
      return new THREE.BoxGeometry(w, h, d);
    }
  }
}

/**
 * Compiles a declarative ComponentSceneSpec into a grounded, centered THREE.Group.
 */
export function buildAssemblyFromSpec(
  spec: ComponentSceneSpec,
  palette: AssemblyMaterialPalette,
  scales: { heightScale: number; widthScale: number },
): THREE.Group {
  const root = new THREE.Group();
  const unit = spec.unitScale ?? 1;

  for (const part of spec.parts) {
    const geo = createPartGeometry(part);
    if (!geo) continue;

    const mat = selectMaterial(part.materialSlot, palette);
    const repeatCount = part.repeatRingCount && part.repeatRingCount > 1 ? part.repeatRingCount : 1;

    if (repeatCount > 1) {
      const ringRadius = part.repeatRadius ?? 0.5;
      for (let i = 0; i < repeatCount; i += 1) {
        const angle = (i * Math.PI * 2) / repeatCount;
        const instanceGeo = i === 0 ? geo : geo.clone();
        const mesh = new THREE.Mesh(instanceGeo, mat);
        mesh.name = `${part.id}-${i + 1}`;
        mesh.position.set(
          part.position[0] + Math.cos(angle) * ringRadius,
          part.position[1],
          part.position[2] + Math.sin(angle) * ringRadius,
        );
        if (part.rotation) {
          mesh.rotation.set(part.rotation[0], part.rotation[1] + -angle, part.rotation[2]);
        } else {
          mesh.rotation.y = -angle;
        }
        if (part.scale) {
          mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        root.add(mesh);
      }
    } else {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = part.id;
      mesh.position.set(part.position[0], part.position[1], part.position[2]);
      if (part.rotation) {
        mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
      }
      if (part.scale) {
        mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  root.scale.set(
    scales.widthScale * unit,
    scales.heightScale * unit,
    scales.widthScale * unit,
  );
  root.updateMatrixWorld(true);

  // Auto-ground assembly cleanly on studio plinth (y >= 0.01)
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const centerX = (box.min.x + box.max.x) / 2;
    const centerZ = (box.min.z + box.max.z) / 2;
    root.position.x -= centerX;
    root.position.z -= centerZ;
    root.position.y -= box.min.y - 0.01;
  }

  return root;
}
