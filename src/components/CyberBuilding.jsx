import { useRef, useMemo, useState, useEffect, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom, ChromaticAberration, Vignette } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import * as THREE from 'three';
import { Search, BookOpen, Code, Brain, Loader } from 'lucide-react';
import { SearchPreview, PrerequisitesPreview, CodeEditorPreview, QuizPreview } from './FloorPreview';
import '../styles/cyber-building.css';
import { CyberCity, FlyingCars } from './CyberCityBackground';

const floorData = [
  { id: 1, title: '\u641C\u7D22\u9879\u76EE', subtitle: 'SEARCH', desc: '\u63A2\u7D22 GitHub \u4F18\u8D28\u5F00\u6E90\u9879\u76EE\uFF0CAI \u667A\u80FD\u63A8\u8350', icon: Search, color: '#00d4ff' },
  { id: 2, title: '\u524D\u7F6E\u77E5\u8BC6', subtitle: 'LEARN', desc: '\u5728\u7EBF\u5B66\u4E60\u6838\u5FC3\u6982\u5FF5\uFF0C\u652F\u6301\u4EE3\u7801\u8FD0\u884C', icon: BookOpen, color: '#a855f7' },
  { id: 3, title: 'AI \u89E3\u8BFB', subtitle: 'ANALYZE', desc: '\u667A\u80FD\u5206\u6790\u4EE3\u7801\u7ED3\u6784\u4E0E\u903B\u8F91', icon: Code, color: '#22c55e' },
  { id: 4, title: '\u505A\u9898\u5DE9\u56FA', subtitle: 'PRACTICE', desc: 'AI \u751F\u6210\u9898\u76EE\uFF0C\u68C0\u9A8C\u5B66\u4E60\u6210\u679C', icon: Brain, color: '#f59e0b' },
];

const DEFAULT_SCALE = 4.5;
const DEFAULT_Y = -2;

function useTargetValues(activeFloor, floorProgress) {
  const targetValues = useRef({
    rotation: -Math.PI / 5,
    scale: DEFAULT_SCALE,
    y: DEFAULT_Y,
    opacity: 1
  });

  useMemo(() => {
    const isLeftRotation = activeFloor % 2 === 1;
    const sideRotation = isLeftRotation ? Math.PI / 5 : -Math.PI / 5;
    let targetRotation = sideRotation;
    let targetScale = DEFAULT_SCALE;
    let targetY = DEFAULT_Y;
    let targetOpacity = 1;

    if (activeFloor >= 0 && activeFloor < 4) {
      const p = floorProgress;
      const maxScale = 30;
      const baseFloorOffset = activeFloor * 0.8;

      if (p < 0.2) {
        const t = p / 0.2;
        targetRotation = THREE.MathUtils.lerp(sideRotation, 0, t);
        targetScale = THREE.MathUtils.lerp(DEFAULT_SCALE, 15, t);
        targetY = DEFAULT_Y - baseFloorOffset * (targetScale / DEFAULT_SCALE);
        targetOpacity = 1;
      } else if (p < 0.4) {
        const t = (p - 0.2) / 0.2;
        targetRotation = 0;
        targetScale = THREE.MathUtils.lerp(15, maxScale, t);
        targetY = DEFAULT_Y - baseFloorOffset * (targetScale / DEFAULT_SCALE);
        targetOpacity = 1 - t;
      } else if (p < 0.6) {
        targetRotation = 0;
        targetScale = maxScale;
        targetY = DEFAULT_Y - baseFloorOffset * (targetScale / DEFAULT_SCALE);
        targetOpacity = 0;
      } else if (p < 0.8) {
        const t = (p - 0.6) / 0.2;
        targetRotation = 0;
        targetScale = THREE.MathUtils.lerp(maxScale, 15, t);
        targetY = DEFAULT_Y - baseFloorOffset * (targetScale / DEFAULT_SCALE);
        targetOpacity = t;
      } else {
        const t = (p - 0.8) / 0.2;
        const nextSideRotation = (activeFloor + 1) % 2 === 1 ? Math.PI / 5 : -Math.PI / 5;
        targetRotation = THREE.MathUtils.lerp(0, nextSideRotation, t);
        targetScale = THREE.MathUtils.lerp(15, DEFAULT_SCALE, t);
        const currentOffset = baseFloorOffset * (targetScale / DEFAULT_SCALE);
        targetY = THREE.MathUtils.lerp(DEFAULT_Y - currentOffset, DEFAULT_Y, t);
        targetOpacity = 1;
      }
    }

    targetValues.current = { rotation: targetRotation, scale: targetScale, y: targetY, opacity: targetOpacity };
  }, [activeFloor, floorProgress]);

  return targetValues;
}

function BuildingModel({ targetValues }) {
  const modelRef = useRef();
  const { scene } = useGLTF('/models/building.glb');
  const clonedScene = useMemo(() => scene.clone(), [scene]);

  useFrame(() => {
    if (!modelRef.current) return;
    const { rotation, scale, y, opacity } = targetValues.current;

    modelRef.current.rotation.y += (rotation - modelRef.current.rotation.y) * 0.1;
    modelRef.current.scale.x += (scale - modelRef.current.scale.x) * 0.1;
    modelRef.current.scale.y = modelRef.current.scale.x;
    modelRef.current.scale.z = modelRef.current.scale.x;
    modelRef.current.position.y += (y - modelRef.current.position.y) * 0.1;

    const currentOpacity = modelRef.current.userData.opacity ?? 1;
    if (Math.abs(opacity - currentOpacity) > 0.01) {
      modelRef.current.userData.opacity = opacity;
      clonedScene.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.opacity = opacity;
          child.material.transparent = true;
        }
      });
    }
  });

  useEffect(() => {
    clonedScene.traverse((child) => {
      if (child.isMesh && child.material) {
        if (child.material.emissive) {
          child.material.emissiveIntensity = 2;
        }
        child.material.transparent = true;
        child.material.needsUpdate = true;
      }
    });
  }, [clonedScene]);

  return (
    <primitive
      ref={modelRef}
      object={clonedScene}
      scale={DEFAULT_SCALE}
      position={[0, DEFAULT_Y, 0]}
      rotation={[0, -Math.PI / 5, 0]}
    />
  );
}

function CameraController() {
  const { camera } = useThree();
  useFrame(() => {
    camera.position.set(0, 1, 12);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

function LoadingFallback() {
  return (
    <mesh>
      <boxGeometry args={[2, 4, 2]} />
      <meshStandardMaterial color="#1a1a2e" wireframe />
    </mesh>
  );
}

function Scene({ activeFloor, floorProgress }) {
  const targetValues = useTargetValues(activeFloor, floorProgress);

  return (
    <>
      <color attach="background" args={['#1a1a2e']} />
      <fog attach="fog" args={['#1a1a2e', 20, 55]} />

      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 5, 5]} intensity={1.2} />
      <pointLight position={[0, 3, 5]} color="#00d4ff" intensity={3} distance={30} />
      <pointLight position={[-4, 1, 3]} color="#a855f7" intensity={2} distance={20} />
      <pointLight position={[4, -1, 4]} color="#22c55e" intensity={1.8} distance={18} />
      <pointLight position={[0, -3, 6]} color="#f59e0b" intensity={1.5} distance={15} />
      <pointLight position={[-2, 4, 2]} color="#ec4899" intensity={1.2} distance={12} />
      <pointLight position={[0, 0, 8]} color="#ffffff" intensity={1} distance={20} />

      <CameraController />

      <CyberCity targetValues={targetValues} />
      <FlyingCars targetValues={targetValues} />

      <Suspense fallback={<LoadingFallback />}>
        <BuildingModel targetValues={targetValues} />
      </Suspense>

      <EffectComposer multisampling={0}>
        <Bloom intensity={0.5} luminanceThreshold={0.2} luminanceSmoothing={0.9} radius={0.8} />
        <ChromaticAberration blendFunction={BlendFunction.NORMAL} offset={new THREE.Vector2(0.0005, 0.0005)} />
        <Vignette offset={0.4} darkness={0.4} blendFunction={BlendFunction.NORMAL} />
      </EffectComposer>
    </>
  );
}

export default function CyberBuilding() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeFloor, setActiveFloor] = useState(-1);
  const [floorProgress, setFloorProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const containerRef = useRef(null);
  const scrollRAF = useRef(null);
  const virtualScroll = useRef(0);

  useEffect(() => {
    useGLTF.preload('/models/building.glb');
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const handleWheel = (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const containerHeight = rect.height;
      const windowHeight = window.innerHeight;
      const maxScroll = containerHeight - windowHeight;
      const currentScroll = Math.max(0, -rect.top);
      const shouldIntercept = rect.top <= 0 && rect.bottom > windowHeight;

      if (shouldIntercept) {
        if (currentScroll >= maxScroll - 1 && e.deltaY > 0) { virtualScroll.current = maxScroll; return; }
        if (currentScroll <= 1 && e.deltaY < 0) { virtualScroll.current = 0; return; }
        e.preventDefault();
        e.stopPropagation();
        virtualScroll.current += e.deltaY * 0.03;
        virtualScroll.current = Math.max(0, Math.min(maxScroll, virtualScroll.current));
        const containerTop = window.scrollY + rect.top;
        window.scrollTo({ top: containerTop + virtualScroll.current, behavior: 'instant' });
      }
    };

    const handleScroll = () => {
      if (scrollRAF.current) return;
      scrollRAF.current = requestAnimationFrame(() => {
        if (!containerRef.current) { scrollRAF.current = null; return; }
        const rect = containerRef.current.getBoundingClientRect();
        const containerHeight = rect.height;
        const windowHeight = window.innerHeight;
        const scrolled = Math.max(0, -rect.top);
        const scrollableHeight = containerHeight - windowHeight;
        virtualScroll.current = scrolled;
        let progress = (scrolled / scrollableHeight) * 100;
        progress = Math.max(0, Math.min(100, progress));
        setScrollProgress(progress);

        if (progress < 5) {
          setActiveFloor(-1);
          setFloorProgress(0);
        } else if (progress >= 95) {
          setActiveFloor(-1);
          setFloorProgress(0);
        } else {
          const adjustedProgress = (progress - 5) / 90;
          const floor = Math.min(3, Math.floor(adjustedProgress * 4));
          const fp = (adjustedProgress * 4) - floor;
          setActiveFloor(floor);
          setFloorProgress(fp);
        }
        scrollRAF.current = null;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('wheel', handleWheel, { passive: false });
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('wheel', handleWheel);
      if (scrollRAF.current) cancelAnimationFrame(scrollRAF.current);
    };
  }, []);

  const currentFloor = activeFloor >= 0 && activeFloor < 4 ? floorData[activeFloor] : null;
  const CurrentIcon = currentFloor?.icon;

  const infoOpacity = useMemo(() => {
    if (activeFloor < 0 || activeFloor >= 4) return 0;
    const p = floorProgress;
    if (p < 0.2) return 0;
    if (p < 0.4) return (p - 0.2) / 0.2;
    if (p < 0.6) return 1;
    if (p < 0.8) return 1 - (p - 0.6) / 0.2;
    return 0;
  }, [activeFloor, floorProgress]);

  const showFloorInfo = infoOpacity > 0;

  return (
    <div className="cyber-building-container" ref={containerRef}>
      <div className="cyber-building-sticky">
        <div className="cyber-canvas-wrapper">
          <Canvas
            camera={{ position: [0, 1, 12], fov: 45 }}
            gl={{ antialias: false, powerPreference: 'high-performance' }}
            dpr={[1, 1.5]}
          >
            <Scene activeFloor={activeFloor} floorProgress={floorProgress} />
          </Canvas>
        </div>

        {isLoading && (
          <div className="cyber-loading">
            <Loader className="spin" size={32} />
            <span>{'\u52A0\u8F7D 3D \u6A21\u578B...'}</span>
          </div>
        )}

        <div
          className={`cyber-floor-info ${showFloorInfo ? 'visible' : ''}`}
          style={{ opacity: infoOpacity }}
        >
          {currentFloor && (
            <div className={`floor-layout ${activeFloor % 2 === 0 ? 'text-left' : 'text-right'}`}>
              <div className="floor-text-side">
                <div className="cyber-floor-icon" style={{ background: `${currentFloor.color}20`, borderColor: currentFloor.color }}>
                  <CurrentIcon size={28} style={{ color: currentFloor.color }} />
                </div>
                <div className="cyber-floor-badge" style={{ borderColor: currentFloor.color, color: currentFloor.color }}>
                  {currentFloor.subtitle}
                </div>
                <h2 style={{ color: currentFloor.color }}>{currentFloor.title}</h2>
                <p>{currentFloor.desc}</p>
                <div className="cyber-floor-number" style={{ color: currentFloor.color }}>
                  {currentFloor.id}F
                </div>
              </div>
              <div className="floor-content-side">
                {activeFloor === 0 && <SearchPreview />}
                {activeFloor === 1 && <PrerequisitesPreview />}
                {activeFloor === 2 && <CodeEditorPreview />}
                {activeFloor === 3 && <QuizPreview />}
              </div>
            </div>
          )}
        </div>

        <div className={`cyber-scroll-hint ${scrollProgress > 5 ? 'hidden' : ''}`}>
          <div className="cyber-mouse" />
          <span>{'\u5411\u4E0B\u6EDA\u52A8\u63A2\u7D22'}</span>
        </div>
      </div>
    </div>
  );
}

useGLTF.preload('/models/building.glb');
