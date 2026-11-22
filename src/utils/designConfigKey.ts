import type {
  StudioCraftId,
  StudioSizeId,
  SurfaceFinishType,
  ThreeDMotif,
} from '../types/craftmitra';

export interface DesignConfigFingerprintInput {
  craftType: StudioCraftId;
  primaryColor: string;
  accentColor: string;
  finish: SurfaceFinishType;
  motif: ThreeDMotif;
  patternDensity: number;
  size: StudioSizeId;
  customDimensions: string;
  productionBrief: string;
}

export function computeDesignConfigKey(params: DesignConfigFingerprintInput): string {
  return JSON.stringify([
    params.craftType,
    params.primaryColor.trim().toLowerCase(),
    params.accentColor.trim().toLowerCase(),
    params.finish,
    params.motif,
    Number((params.patternDensity ?? 1.1).toFixed(2)),
    params.size,
    params.customDimensions.trim(),
    params.productionBrief.trim(),
  ]);
}
