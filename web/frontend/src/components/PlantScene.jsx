import { useEffect, useRef } from 'react';
import { createScene } from '../three/plantScene';

// Declarative wrapper around the imperative three.js scene. Creates it once,
// forwards the `state` prop as a mood, and disposes on unmount.
export default function PlantScene({ state }) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);

  useEffect(() => {
    const scene = createScene(canvasRef.current);
    sceneRef.current = scene;
    return () => { scene.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => {
    if (sceneRef.current && state) sceneRef.current.setState(state);
  }, [state]);

  return (
    <div className="scene-wrap">
      <canvas ref={canvasRef} aria-label="3D plant" />
    </div>
  );
}
