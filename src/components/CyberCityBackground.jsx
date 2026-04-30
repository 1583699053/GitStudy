import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const DEFAULT_SCALE = 4.5;

function rng(s) {
  let x = Math.sin(s * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

// 全息 shader 材质
// 扫描线用 vLocalY：mesh 在建筑 group 内的局部 Y（position.y 经 modelMatrix 只到 group 层级）
// uHeight 是建筑总高度（局部坐标），扫描线在 [0, uHeight] 范围内循环
function makeHoloShaderMaterial(color, scanSpeed, seed, height) {
  const c = new THREE.Color(color);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: c },
      uTime: { value: 0 },
      uScanSpeed: { value: scanSpeed },
      uSeed: { value: seed },
      uOpacityMult: { value: 1.0 },
      uHeight: { value: height },
      uGroupMatrixInverse: { value: new THREE.Matrix4() },
    },
    vertexShader: `
      uniform mat4 uGroupMatrixInverse;
      varying float vLocalY;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        // 把世界坐标转回建筑 group 的局部坐标，取 Y 分量
        vec4 groupLocal = uGroupMatrixInverse * worldPos;
        vLocalY = groupLocal.y;
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uScanSpeed;
      uniform float uSeed;
      uniform float uOpacityMult;
      uniform float uHeight;
      varying float vLocalY;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // 边缘发光 (fresnel)
        float fresnel = 1.0 - abs(dot(vNormal, vViewDir));
        fresnel = pow(fresnel, 2.0) * 0.8;

        // 扫描线 - 基于建筑局部 Y，从 0 扫到 uHeight 循环
        float scanFrac = mod(uTime * uScanSpeed + uSeed * 0.37, 1.0);
        float scanLocalY = scanFrac * uHeight;
        float scanDist = abs(vLocalY - scanLocalY);
        float scanLine = smoothstep(0.06, 0.0, scanDist) * 0.6;

        // 细横纹
        float hLines = smoothstep(0.48, 0.5, abs(fract(vLocalY * 8.0) - 0.5)) * 0.15;

        float baseAlpha = 0.06 + fresnel + scanLine + hLines;
        vec3 glow = uColor * (0.8 + fresnel * 2.0 + scanLine * 3.0);

        gl_FragColor = vec4(glow, baseAlpha * uOpacityMult);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function makeEdgeMaterial(color) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 4,
    transparent: true,
    opacity: 0.5,
    toneMapped: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// 全息大厦 - 每栋楼共享一个 shader 材质
// 通过 useFrame 把 group 的 matrixWorld 逆矩阵传给 shader，让扫描线在局部空间工作
function HoloTower({ position, height, width, color, seed, type }) {
  const groupRef = useRef();
  const matRef = useRef(null);
  const scanSpeed = 0.3 + rng(seed * 7.1) * 0.4;

  const material = useMemo(() => {
    const mat = makeHoloShaderMaterial(color, scanSpeed, seed, height);
    matRef.current = mat;
    return mat;
  }, [color, scanSpeed, seed, height]);

  const edgeMat = useMemo(() => makeEdgeMaterial(color), [color]);

  const _invMat = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    if (!matRef.current || !groupRef.current) return;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    // 把 group 的世界矩阵逆传给 shader，用于将世界坐标转回 group 局部坐标
    groupRef.current.updateWorldMatrix(true, false);
    _invMat.copy(groupRef.current.matrixWorld).invert();
    matRef.current.uniforms.uGroupMatrixInverse.value.copy(_invMat);
  });

  const segs = 2;
  const cylSegs = 24;
  const TowerComponent = TOWER_BUILDERS[type % TOWER_BUILDERS.length];

  return (
    <group ref={groupRef} position={position}>
      <TowerComponent
        height={height} width={width} color={color}
        material={material} edgeMat={edgeMat}
        segs={segs} cylSegs={cylSegs} seed={seed}
      />
      <mesh position={[0, 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[width * 0.6, width * 0.65, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={3} transparent opacity={0.3} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// ===== 造型 A: 尖塔型 =====
function BuildSpire({ height, width, material, edgeMat, segs }) {
  const topW = width * 0.5;
  return (
    <group>
      <mesh position={[0, height * 0.35, 0]} material={material}>
        <boxGeometry args={[width, height * 0.7, width * 0.8, segs, segs, segs]} />
      </mesh>
      <mesh position={[0, height * 0.8, 0]} material={material}>
        <boxGeometry args={[topW, height * 0.3, topW * 0.8, segs, segs, segs]} />
      </mesh>
      <mesh position={[0, height + height * 0.12, 0]} material={material}>
        <coneGeometry args={[topW * 0.18, height * 0.28, 8]} />
      </mesh>
      <mesh position={[0, height + height * 0.28, 0]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial color={material.uniforms.uColor.value} emissive={material.uniforms.uColor.value} emissiveIntensity={12} toneMapped={false} transparent depthWrite={false} />
      </mesh>
      {[0.7].map((y, i) => (
        <mesh key={i} position={[0, height * y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[width * 0.35, width * 0.37, 16]} />
          {edgeMat && <primitive object={edgeMat} attach="material" />}
        </mesh>
      ))}
    </group>
  );
}

// ===== 造型 B: 阶梯退台型 =====
function BuildStepped({ height, width, material, segs }) {
  const layers = [
    { w: width, h: height * 0.45, y: height * 0.225 },
    { w: width * 0.68, h: height * 0.3, y: height * 0.6 },
    { w: width * 0.4, h: height * 0.25, y: height * 0.875 },
  ];
  return (
    <group>
      {layers.map((l, i) => (
        <mesh key={i} position={[0, l.y, 0]} material={material}>
          <boxGeometry args={[l.w, l.h, l.w * 0.75, segs, segs, segs]} />
        </mesh>
      ))}
    </group>
  );
}

// ===== 造型 C: 双塔型 =====
function BuildTwin({ height, width, material, segs }) {
  const gap = width * 0.38;
  const tw = width * 0.36;
  return (
    <group>
      <mesh position={[-gap, height * 0.5, 0]} material={material}>
        <boxGeometry args={[tw, height, tw * 0.8, segs, segs, segs]} />
      </mesh>
      <mesh position={[gap, height * 0.43, 0]} material={material}>
        <boxGeometry args={[tw, height * 0.86, tw * 0.8, segs, segs, segs]} />
      </mesh>
      <mesh position={[0, height * 0.6, 0]} material={material}>
        <boxGeometry args={[gap * 2 + tw, height * 0.04, tw * 0.35, segs, 1, 1]} />
      </mesh>
    </group>
  );
}

// ===== 造型 D: 裙楼型 =====
function BuildPodium({ height, width, material, segs }) {
  const podH = height * 0.3;
  const towH = height * 0.7;
  return (
    <group>
      <mesh position={[0, podH * 0.5, 0]} material={material}>
        <boxGeometry args={[width * 1.2, podH, width * 0.9, segs, segs, segs]} />
      </mesh>
      <mesh position={[0, podH + towH * 0.5, 0]} material={material}>
        <boxGeometry args={[width * 0.55, towH, width * 0.5, segs, segs, segs]} />
      </mesh>
    </group>
  );
}

// ===== 造型 E: 圆柱塔型 =====
function BuildCylinder({ height, width, material, cylSegs, color }) {
  const r = width * 0.4;
  return (
    <group>
      <mesh position={[0, height * 0.5, 0]} material={material}>
        <cylinderGeometry args={[r, r * 1.08, height, cylSegs, 8]} />
      </mesh>
      {[0.3, 0.6, 0.85].map((y, i) => (
        <mesh key={i} position={[0, height * y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r * 1.08, 0.004, 4, 24]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={6} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[0, height + 0.04, 0]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={12} toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

const TOWER_BUILDERS = [BuildSpire, BuildStepped, BuildTwin, BuildPodium, BuildCylinder];

// 全息飞行汽车
function FlyingCar({ curve, speed, color, size = 1, offset = 0 }) {
  const groupRef = useRef();
  const trailPositions = useRef([]);
  const TRAIL_LENGTH = 30;

  const trailGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TRAIL_LENGTH * 3);
    const sizes = new Float32Array(TRAIL_LENGTH);
    const opacities = new Float32Array(TRAIL_LENGTH);
    for (let i = 0; i < TRAIL_LENGTH; i++) {
      sizes[i] = (1 - i / TRAIL_LENGTH) * 0.12 * size;
      opacities[i] = (1 - i / TRAIL_LENGTH) * 0.8;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('opacity', new THREE.BufferAttribute(opacities, 1));
    return geo;
  }, [size]);

  const trailMaterial = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: `
      attribute float size;
      attribute float opacity;
      varying float vOpacity;
      void main() {
        vOpacity = opacity;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (200.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vOpacity;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        vec3 core = mix(uColor, vec3(1.0), glow * 0.6);
        gl_FragColor = vec4(core, vOpacity * glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [color]);

  const holoCarM = useMemo(() => makeHoloShaderMaterial(color, 2.0, 99, 0.1), [color]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = ((clock.getElapsedTime() * speed + offset) % 1 + 1) % 1;
    const pos = curve.getPointAt(t);
    const lookAt = curve.getPointAt((t + 0.01) % 1);
    groupRef.current.position.copy(pos);
    groupRef.current.lookAt(lookAt);
    trailPositions.current.unshift(pos.clone());
    if (trailPositions.current.length > TRAIL_LENGTH) trailPositions.current.pop();
    const posAttr = trailGeometry.getAttribute('position');
    for (let i = 0; i < TRAIL_LENGTH; i++) {
      if (i < trailPositions.current.length) {
        const p = trailPositions.current[i];
        posAttr.setXYZ(i, p.x, p.y, p.z);
      }
    }
    posAttr.needsUpdate = true;
    holoCarM.uniforms.uTime.value = clock.getElapsedTime();
  });

  const s = size;
  return (
    <>
      <group ref={groupRef}>
        <mesh material={holoCarM}>
          <boxGeometry args={[0.12 * s, 0.05 * s, 0.35 * s, 2, 1, 2]} />
        </mesh>
        <mesh position={[0, 0.035 * s, 0.03 * s]} material={holoCarM}>
          <boxGeometry args={[0.08 * s, 0.03 * s, 0.12 * s, 1, 1, 1]} />
        </mesh>
        <mesh position={[-0.08 * s, -0.01 * s, -0.12 * s]} material={holoCarM}>
          <cylinderGeometry args={[0.015 * s, 0.025 * s, 0.1 * s, 8]} />
        </mesh>
        <mesh position={[0.08 * s, -0.01 * s, -0.12 * s]} material={holoCarM}>
          <cylinderGeometry args={[0.015 * s, 0.025 * s, 0.1 * s, 8]} />
        </mesh>
        <pointLight position={[-0.08 * s, -0.01 * s, -0.18 * s]} color={color} intensity={3} distance={1.5} />
        <pointLight position={[0.08 * s, -0.01 * s, -0.18 * s]} color={color} intensity={3} distance={1.5} />
        <mesh position={[0, 0, 0.18 * s]}>
          <sphereGeometry args={[0.02 * s, 6, 6]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={8} toneMapped={false} transparent depthWrite={false} />
        </mesh>
        <mesh position={[-0.05 * s, 0, -0.18 * s]}>
          <sphereGeometry args={[0.015 * s, 4, 4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={10} toneMapped={false} transparent depthWrite={false} />
        </mesh>
        <mesh position={[0.05 * s, 0, -0.18 * s]}>
          <sphereGeometry args={[0.015 * s, 4, 4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={10} toneMapped={false} transparent depthWrite={false} />
        </mesh>
      </group>
      <points geometry={trailGeometry} material={trailMaterial} />
    </>
  );
}

// 背景城市
function CyberCity({ targetValues }) {
  const groupRef = useRef();

  const buildings = useMemo(() => {
    const colors = ['#00d4ff', '#a855f7', '#ec4899', '#22c55e', '#f59e0b', '#ff3366', '#00ffaa'];
    // 布局策略：group 旋转 -36°，缩放 4.5x
    // 世界X ≈ (x*0.809 + z*0.588) * 4.5
    // 世界Z ≈ (-x*0.588 + z*0.809) * 4.5 (越负越远离相机)
    // 确保每栋楼的世界X间隔 >= 3，且世界Z < 0（在主建筑后方或两侧）
    return [
      // === 屏幕最左 (世界X ≈ -18 ~ -12) ===
      { id: 0,  position: [-4.0, -0.8, -1.5], height: 2.2, width: 0.36, color: colors[0], seed: 1,  type: 0 },
      { id: 1,  position: [-2.5, -0.8,  0.0], height: 2.0, width: 0.32, color: colors[1], seed: 2,  type: 4 },
      { id: 2,  position: [-3.8, -0.8,  0.8], height: 1.8, width: 0.28, color: colors[5], seed: 3,  type: 3 },
      // === 屏幕左中 (世界X ≈ -12 ~ -6) ===
      { id: 3,  position: [-2.8, -0.8, -1.5], height: 2.4, width: 0.38, color: colors[2], seed: 4,  type: 1 },
      { id: 4,  position: [-1.2, -0.8,  1.2], height: 1.9, width: 0.30, color: colors[4], seed: 5,  type: 2 },
      { id: 5,  position: [-1.5, -0.8, -2.5], height: 2.1, width: 0.34, color: colors[6], seed: 6,  type: 0 },
      // === 屏幕中央偏左 (世界X ≈ -6 ~ 0) ===
      { id: 6,  position: [-1.0, -0.8, -1.5], height: 2.0, width: 0.30, color: colors[3], seed: 7,  type: 3 },
      // === 后方中央 ===
      { id: 7,  position: [ 0.0, -0.8, -3.0], height: 2.5, width: 0.38, color: colors[1], seed: 8,  type: 1 },
      // === 屏幕中央偏右 (世界X ≈ 0 ~ 6) ===
      { id: 8,  position: [ 1.0, -0.8, -1.5], height: 2.0, width: 0.30, color: colors[5], seed: 9,  type: 4 },
      // === 屏幕右中 (世界X ≈ 6 ~ 12) ===
      { id: 9,  position: [ 2.0, -0.8, -1.0], height: 2.3, width: 0.36, color: colors[0], seed: 10, type: 2 },
      { id: 10, position: [ 1.0, -0.8,  1.8], height: 1.7, width: 0.28, color: colors[2], seed: 11, type: 0 },
      { id: 11, position: [ 2.5, -0.8, -2.0], height: 2.1, width: 0.34, color: colors[4], seed: 12, type: 3 },
      // === 屏幕最右 (世界X ≈ 12 ~ 18) ===
      { id: 12, position: [ 3.5, -0.8, -0.5], height: 2.0, width: 0.32, color: colors[6], seed: 13, type: 1 },
      { id: 13, position: [ 4.2, -0.8, -0.5], height: 2.2, width: 0.34, color: colors[3], seed: 14, type: 4 },
      { id: 14, position: [ 3.0, -0.8,  2.2], height: 1.8, width: 0.30, color: colors[5], seed: 15, type: 2 },
    ];
  }, []);

  useFrame(() => {
    if (!groupRef.current || !targetValues?.current) return;
    const { rotation, scale, opacity } = targetValues.current;
    groupRef.current.rotation.y += (rotation - groupRef.current.rotation.y) * 0.1;
    groupRef.current.scale.x += (scale - groupRef.current.scale.x) * 0.1;
    groupRef.current.scale.y = groupRef.current.scale.x;
    groupRef.current.scale.z = groupRef.current.scale.x;

    const cur = groupRef.current.userData.opacity ?? 1;
    if (Math.abs(opacity - cur) > 0.01) {
      groupRef.current.userData.opacity = opacity;
      groupRef.current.traverse((child) => {
        if (child.isMesh && child.material) {
          if (child.material.uniforms?.uOpacityMult) {
            child.material.uniforms.uOpacityMult.value = opacity;
          } else {
            const baseOp = child.material.userData?.baseOpacity ?? child.material.opacity;
            if (!child.material.userData?.baseOpacity) child.material.userData = { baseOpacity: baseOp };
            child.material.opacity = baseOp * opacity;
          }
        }
      });
    }
  });

  return (
    <group ref={groupRef} scale={[DEFAULT_SCALE, DEFAULT_SCALE, DEFAULT_SCALE]} rotation={[0, -Math.PI / 5, 0]}>
      {buildings.map((b) => <HoloTower key={b.id} {...b} />)}
    </group>
  );
}

// 飞行汽车群
function FlyingCars({ targetValues }) {
  const groupRef = useRef();

  const curves = useMemo(() => [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.5, 2.0, 1.0), new THREE.Vector3(-1.5, 2.3, -1.5),
      new THREE.Vector3(1.0, 2.1, -2.5), new THREE.Vector3(3.5, 2.4, -1.0),
      new THREE.Vector3(3.0, 2.0, 1.5), new THREE.Vector3(0.5, 1.8, 2.0),
      new THREE.Vector3(-2.5, 2.1, 1.5),
    ], true, 'catmullrom', 0.5),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.0, 1.2, 0.5), new THREE.Vector3(2.0, 1.5, -2.0),
      new THREE.Vector3(-1.0, 1.3, -2.5), new THREE.Vector3(-3.5, 1.6, -0.5),
      new THREE.Vector3(-2.5, 1.2, 2.0), new THREE.Vector3(0.5, 1.4, 2.5),
      new THREE.Vector3(3.0, 1.1, 1.5),
    ], true, 'catmullrom', 0.5),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.0, 0.5, 1.5), new THREE.Vector3(0.0, 0.7, 0.0),
      new THREE.Vector3(2.5, 0.5, -1.5), new THREE.Vector3(4.0, 0.8, 0.5),
      new THREE.Vector3(2.0, 0.6, 2.0), new THREE.Vector3(-1.0, 0.5, 2.5),
      new THREE.Vector3(-3.0, 0.7, 0.5),
    ], true, 'catmullrom', 0.5),
  ], []);

  const carConfigs = useMemo(() => [
    { curve: curves[0], speed: 0.035, color: '#00d4ff', size: 1.0, offset: 0 },
    { curve: curves[0], speed: 0.035, color: '#ff3366', size: 0.8, offset: 0.33 },
    { curve: curves[0], speed: 0.035, color: '#a855f7', size: 0.7, offset: 0.66 },
    { curve: curves[1], speed: 0.045, color: '#00ffaa', size: 0.9, offset: 0 },
    { curve: curves[1], speed: 0.045, color: '#f59e0b', size: 0.75, offset: 0.4 },
    { curve: curves[1], speed: 0.045, color: '#ec4899', size: 0.65, offset: 0.75 },
    { curve: curves[2], speed: 0.06, color: '#22c55e', size: 0.85, offset: 0.15 },
    { curve: curves[2], speed: 0.06, color: '#00d4ff', size: 0.7, offset: 0.55 },
  ], [curves]);

  useFrame(() => {
    if (!groupRef.current || !targetValues?.current) return;
    const { rotation, scale, opacity } = targetValues.current;
    groupRef.current.rotation.y += (rotation - groupRef.current.rotation.y) * 0.1;
    groupRef.current.scale.x += (scale - groupRef.current.scale.x) * 0.1;
    groupRef.current.scale.y = groupRef.current.scale.x;
    groupRef.current.scale.z = groupRef.current.scale.x;
    const cur = groupRef.current.userData.opacity ?? 1;
    if (Math.abs(opacity - cur) > 0.01) {
      groupRef.current.userData.opacity = opacity;
      groupRef.current.traverse((child) => {
        if (child.isMesh && child.material) {
          if (child.material.uniforms?.uOpacityMult) {
            child.material.uniforms.uOpacityMult.value = opacity;
          } else {
            const baseOp = child.material.userData?.baseOpacity ?? child.material.opacity;
            if (!child.material.userData?.baseOpacity) child.material.userData = { baseOpacity: baseOp };
            child.material.opacity = baseOp * opacity;
          }
        }
      });
    }
  });

  return (
    <group ref={groupRef} scale={[DEFAULT_SCALE, DEFAULT_SCALE, DEFAULT_SCALE]} rotation={[0, -Math.PI / 5, 0]}>
      {carConfigs.map((config, i) => <FlyingCar key={i} {...config} />)}
    </group>
  );
}

export { CyberCity, FlyingCars };
