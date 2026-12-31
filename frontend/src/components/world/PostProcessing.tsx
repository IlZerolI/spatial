import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, RenderPass, EffectPass, SMAAEffect, BloomEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';

export function PostProcessing({ quality }: { quality: string }) {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<any>();
  const renderPassRef = useRef<any>();

  useEffect(() => {
    const composer = new EffectComposer(gl);
    composer.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    renderPassRef.current = renderPass;

    // Skip post-processing for low quality
    if (quality === 'low') {
      return () => {
        composer.dispose();
      };
    }

    // Add SMAA effect for anti-aliasing
    const smaaEffect = new SMAAEffect();
    const smaaPass = new EffectPass(camera, smaaEffect);
    composer.addPass(smaaPass);

    if (quality === 'high' || quality === 'ultra') {
      const bloomEffect = new BloomEffect({
        intensity: 0.2,
        kernelSize: 16,
        resolutionX: 256,
        resolutionY: 256,
        luminanceThreshold: 0.8,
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