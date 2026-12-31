import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  SMAAEffect,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

interface PostProcessingAdvancedProps {
  quality: 'low' | 'medium' | 'high' | 'ultra';
}

export function PostProcessingAdvanced({ quality }: PostProcessingAdvancedProps) {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<any>(null);
  const renderPassRef = useRef<any>(null);

  useEffect(() => {
    const composer = new EffectComposer(gl, {
      multisampling: quality === 'high' || quality === 'ultra' ? 4 : 0,
    });
    composer.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    renderPassRef.current = renderPass;

    if (quality === 'low') {
      composerRef.current = composer;
      return () => composer.dispose();
    }

    const smaaEffect = new SMAAEffect();
    const smaaPass = new EffectPass(camera, smaaEffect);
    composer.addPass(smaaPass);

    if (quality === 'high' || quality === 'ultra') {
      const bloomEffect = new BloomEffect({
        intensity: 0.2,
        kernelSize: 16,
        resolutionX: 256,
        resolutionY: 256,
        luminanceThreshold: 0.85,
        luminanceSmoothing: 0.025,
      });
      const bloomPass = new EffectPass(camera, bloomEffect);
      composer.addPass(bloomPass);
    }

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
      resolution: 256,
    });
    const toneMappingPass = new EffectPass(camera, toneMappingEffect);
    composer.addPass(toneMappingPass);

    composerRef.current = composer;

    return () => {
      composer.dispose();
    };
  }, [gl, scene, camera, size, quality]);

  useFrame((_, delta) => {
    if (composerRef.current) {
      composerRef.current.render(delta);
    }
  }, 1);

  return null;
}