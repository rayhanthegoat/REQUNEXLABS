import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { MarketAsset } from '../types';

interface MarketNexus3DProps {
  assets: MarketAsset[];
  className?: string;
  compact?: boolean;
  onSelectSymbol?: (symbol: string) => void;
}

const _vec3 = new THREE.Vector3();

function createRadialGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.49);
  grad.addColorStop(0, 'rgba(47, 107, 255, 0.24)');
  grad.addColorStop(0.55, 'rgba(124, 77, 255, 0.08)');
  grad.addColorStop(1, 'rgba(5, 8, 17, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  for (let r = 56; r <= 236; r += 45) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 56, cy + Math.sin(angle) * 56);
    ctx.lineTo(cx + Math.cos(angle) * 236, cy + Math.sin(angle) * 236);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function MarketNexus3D({
  assets,
  className = '',
  compact = false,
}: MarketNexus3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const assetsRef = useRef<MarketAsset[]>(assets);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a16);
    scene.fog = new THREE.FogExp2(0x060a16, 0.055);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, compact ? 3.8 : 3.9, compact ? 8.2 : 8.8);
    camera.lookAt(0, 1.0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.replaceChildren(renderer.domElement);

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    // Studio environment reflection for realistic brushed metals & crystal
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Three-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x0f1629, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
    keyLight.position.set(6, 10, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7c4dff, 1.35);
    rimLight.position.set(-6, 5, -7);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x38bdf8, 6, 22, 1.6);
    fillLight.position.set(0, 2.8, 0);
    scene.add(fillLight);

    // Root turntable group for smooth interactive drag rotation
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Grounded circular architectural pedestal (LatheGeometry composite)
    const lathePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(4.65, 0),
      new THREE.Vector2(4.55, 0.14),
      new THREE.Vector2(4.2, 0.24),
      new THREE.Vector2(3.85, 0.28),
      new THREE.Vector2(0, 0.28),
    ];
    const baseGeo = new THREE.LatheGeometry(lathePts, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f1628,
      metalness: 0.72,
      roughness: 0.32,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.receiveShadow = true;
    stageGroup.add(baseMesh);

    // Chamfered trim ring around pedestal edge
    const trimGeo = new THREE.TorusGeometry(4.22, 0.035, 12, 64);
    trimGeo.rotateX(Math.PI / 2);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.9,
      roughness: 0.2,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.75,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.y = 0.25;
    stageGroup.add(trimMesh);

    // Radial holographic grid decal slightly offset above pedestal to avoid Z-fighting
    const gridTex = createRadialGridTexture();
    gridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const gridGeo = new THREE.CircleGeometry(4.0, 48);
    gridGeo.rotateX(-Math.PI / 2);
    const gridMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const gridDisc = new THREE.Mesh(gridGeo, gridMat);
    gridDisc.position.y = 0.3;
    stageGroup.add(gridDisc);

    // Central contact shadow under floating core
    const shadowTex = createContactShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      }),
    );
    shadowDisc.position.y = 0.31;
    stageGroup.add(shadowDisc);

    // Central composite Market Core (multi-part THREE.Group)
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 1.85, 0);
    stageGroup.add(coreGroup);

    const innerGeo = new THREE.OctahedronGeometry(0.68, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x1e2b4d,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.45,
    });
    const innerCore = new THREE.Mesh(innerGeo, innerMat);
    innerCore.castShadow = !isSoftwareGl;
    coreGroup.add(innerCore);

    const shellGeo = new THREE.IcosahedronGeometry(0.95, 0);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x60a5fa,
      metalness: 0.1,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.85,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.95,
      thickness: 1.2,
      ior: 1.5,
      depthWrite: false,
    });
    const shellCore = new THREE.Mesh(shellGeo, shellMat);
    shellCore.renderOrder = 2;
    coreGroup.add(shellCore);

    const ringGeoA = new THREE.TorusGeometry(1.38, 0.032, 12, 64);
    const ringMatA = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.94,
      roughness: 0.2,
    });
    const ringA = new THREE.Mesh(ringGeoA, ringMatA);
    ringA.rotation.set(Math.PI / 3, 0.4, 0);
    coreGroup.add(ringA);

    const ringGeoB = new THREE.TorusGeometry(1.62, 0.025, 12, 64);
    const ringMatB = new THREE.MeshStandardMaterial({
      color: 0x7c4dff,
      metalness: 0.88,
      roughness: 0.24,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.6,
    });
    const ringB = new THREE.Mesh(ringGeoB, ringMatB);
    ringB.rotation.set(-Math.PI / 4, -0.3, 0.5);
    coreGroup.add(ringB);

    const nodeGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.5,
      roughness: 0.2,
      emissive: 0x0284c7,
      emissiveIntensity: 1.0,
    });
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const clasp = new THREE.Mesh(nodeGeo, nodeMat);
      clasp.position.set(Math.cos(angle) * 1.38, Math.sin(angle) * 1.38, 0);
      ringA.add(clasp);
    }

    // 12 Composite Market Asset Towers arranged around the pedestal
    const towerCount = 12;
    const towerRadius = 3.22;
    const plinthGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.18, 6);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x162036,
      metalness: 0.72,
      roughness: 0.48,
    });
    const shaftGeo = new THREE.BoxGeometry(0.26, 1.0, 0.26);
    const capGeo = new THREE.BoxGeometry(0.3, 0.08, 0.3);

    const towers: {
      shaft: THREE.Mesh;
      cap: THREE.Mesh;
      shaftMat: THREE.MeshStandardMaterial;
      capMat: THREE.MeshStandardMaterial;
      currentHeight: number;
    }[] = [];

    for (let i = 0; i < towerCount; i++) {
      const angle = (i / towerCount) * Math.PI * 2;
      const group = new THREE.Group();
      group.position.set(Math.cos(angle) * towerRadius, 0.28, Math.sin(angle) * towerRadius);
      group.lookAt(0, 0.28, 0);

      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.y = 0.09;
      plinth.castShadow = !isSoftwareGl;
      plinth.receiveShadow = true;
      group.add(plinth);

      const shaftMat = new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        metalness: 0.78,
        roughness: 0.28,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.35,
      });
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.y = 0.18 + 0.5;
      shaft.castShadow = !isSoftwareGl;
      group.add(shaft);

      const capMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.4,
        roughness: 0.2,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.85,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.18 + 1.0 + 0.04;
      group.add(cap);

      stageGroup.add(group);
      towers.push({ shaft, cap, shaftMat, capMat, currentHeight: 0.8 });
    }

    // Subtle orbiting ambient particles (InstancedMesh style via Points)
    const particleCount = 120;
    const positionsArr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 2.1 + Math.random() * 4.4;
      const theta = Math.random() * Math.PI * 2;
      positionsArr[i * 3] = Math.cos(theta) * r;
      positionsArr[i * 3 + 1] = 0.6 + Math.random() * 3.6;
      positionsArr[i * 3 + 2] = Math.sin(theta) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positionsArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.055,
      transparent: true,
      opacity: 0.6,
    });
    const particles = new THREE.Points(pGeo, pMat);
    stageGroup.add(particles);

    // Interactive drag orbit state
    let isDragging = false;
    let lastX = 0;
    let targetRotY = 0.35;
    let currentRotY = 0.35;
    let targetPitch = 0;
    let currentPitch = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
      targetPitch = THREE.MathUtils.clamp(ny * 0.18, -0.22, 0.22);
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetRotY += dx * 0.008;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    const startTime = performance.now();
    let lastTime = startTime;
    let frameId = 0;
    let disposed = false;

    const updateTowers = (dt: number) => {
      const list = assetsRef.current;
      for (let i = 0; i < towers.length; i++) {
        const t = towers[i];
        const asset = list[i % Math.max(list.length, 1)];
        const changePct = asset ? asset.changePct : Math.sin(i * 1.1) * 1.8;
        const targetH = THREE.MathUtils.clamp(0.75 + Math.abs(changePct) * 0.28 + (i % 3) * 0.22, 0.45, 2.55);
        t.currentHeight = THREE.MathUtils.damp(t.currentHeight, targetH, 4, dt);
        t.shaft.scale.y = t.currentHeight;
        t.shaft.position.y = 0.18 + t.currentHeight * 0.5;
        t.cap.position.y = 0.18 + t.currentHeight + 0.04;

        if (changePct >= 0) {
          t.shaftMat.color.setHex(0x1d4ed8);
          t.shaftMat.emissive.setHex(0x0f766e);
          t.capMat.color.setHex(0x34d399);
          t.capMat.emissive.setHex(0x10b981);
        } else {
          t.shaftMat.color.setHex(0x4c1d95);
          t.shaftMat.emissive.setHex(0x881337);
          t.capMat.color.setHex(0xfb7185);
          t.capMat.emissive.setHex(0xf43f5e);
        }
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      if (!prefersReducedMotion && !isDragging) {
        targetRotY += dt * 0.18;
      }

      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, 6, dt);
      currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 5, dt);

      stageGroup.rotation.y = currentRotY;
      coreGroup.position.y = 1.85 + Math.sin(elapsed * 1.4) * 0.14;
      innerCore.rotation.y = elapsed * 0.45;
      innerCore.rotation.x = elapsed * 0.25;
      shellCore.rotation.y = -elapsed * 0.28;
      ringA.rotation.z = elapsed * 0.55;
      ringB.rotation.x = -Math.PI / 4 + Math.sin(elapsed * 0.4) * 0.15;
      ringB.rotation.z = -elapsed * 0.35;
      particles.rotation.y = -elapsed * 0.08;

      _vec3.set(0, (compact ? 3.8 : 3.9) + currentPitch * 2.0, compact ? 8.2 : 8.8);
      camera.position.lerp(_vec3, 1 - Math.exp(-4 * dt));
      camera.lookAt(0, 1.05, 0);

      updateTowers(dt);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    // Initial render
    updateTowers(0.016);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      envTex.dispose();
      gridTex.dispose();
      shadowTex.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      trimGeo.dispose();
      trimMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      ringGeoA.dispose();
      ringMatA.dispose();
      ringGeoB.dispose();
      ringMatB.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      shaftGeo.dispose();
      capGeo.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
    };
  }, [compact]);

  return (
    <div
      data-testid="market-nexus-3d"
      className={`relative w-full overflow-hidden rounded-xl bg-[#060a16] border border-white/10 ${className}`}
    >
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#060a16] text-slate-300 text-sm p-6 text-center">
          3D viewport paused — interactive graphics context is unavailable on this device.
        </div>
      )}
    </div>
  );
}
