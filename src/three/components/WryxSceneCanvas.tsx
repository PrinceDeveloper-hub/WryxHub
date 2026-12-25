import type { MotionSpeedMode, WorkstationConfigId } from '../core/types';
import { Hero3DCanvas } from './Hero3DCanvas';

export interface WryxSceneCanvasProps {
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
  onConfigChange?: (config: WorkstationConfigId) => void;
}

export function WryxSceneCanvas({
  configId,
  motionSpeed,
}: WryxSceneCanvasProps) {
  return <Hero3DCanvas configId={configId} motionSpeed={motionSpeed} />;
}
