import { useEffect, useRef } from 'react';
import type { MotionConfig, MotionController, MotionDependencies } from './types';
import { createMotionSystem } from './controller';

/** Mount once beneath your app. Memoize config/dependencies to avoid rebuilding effects. */
export function useAlphaMotion(dependencies: MotionDependencies, config?: MotionConfig) {
  const controller=useRef<MotionController|null>(null);
  useEffect(()=>{
    controller.current=createMotionSystem(document.body,dependencies,config);
    return()=>{controller.current?.destroy();controller.current=null;};
  },[dependencies,config]);
  return controller;
}
export function AlphaMotion({dependencies,config}:{dependencies:MotionDependencies;config?:MotionConfig}) {
  useAlphaMotion(dependencies,config);
  return null;
}
