import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const XBOT_LOCAL_URL = "./assets/xbot.glb";
const XBOT_CDN_URL = "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Xbot.glb";

// Official MIT-licensed Three.js Xbot.glb styled as a sleek matte light-gray studio art mannequin
// with 4 calibrated skeleton poses (Neutral / Hands on Hips / Arms Crossed / Contrapposto).
function createRiggedMannequin(onReady) {
  const root = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x242832,
    roughness: 0.68,
    metalness: 0.1
  });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.64, 0.05, 48), baseMat);
  plinth.position.y = 0.025;
  plinth.receiveShadow = true;
  root.add(plinth);

  const plinthRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.006, 10, 64),
    new THREE.MeshBasicMaterial({ color: 0xe2f855, transparent: true, opacity: 0.36 })
  );
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.052;
  root.add(plinthRing);

  // Clean matte light-gray porcelain clay materials (matching classic artist figure-drawing mannequin)
  const clayBodyMat = new THREE.MeshStandardMaterial({
    color: 0xdcdfe5,
    roughness: 0.72,
    metalness: 0.02
  });
  const clayJointMat = new THREE.MeshStandardMaterial({
    color: 0xb2b7c2,
    roughness: 0.80,
    metalness: 0.04
  });

  let modelRoot = null;
  let baseHipsY = 103.991;
  let soleOffset = null;
  const bones = {};
  const tmpVec = new THREE.Vector3();
  let currentPose = "neutral";

  function getBone(shortName) {
    return bones[`mixamorig:${shortName}`] || bones[`mixamorig${shortName}`] || bones[shortName] || null;
  }

  function setRot(name, x = 0, y = 0, z = 0) {
    const b = getBone(name);
    if (b) b.rotation.set(x, y, z, "XYZ");
  }

  function getLowestFootWorldY() {
    let minY = Infinity;
    for (const n of ["LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"]) {
      const b = getBone(n);
      if (b) {
        b.getWorldPosition(tmpVec);
        if (tmpVec.y < minY) minY = tmpVec.y;
      }
    }
    return minY;
  }

  function resetAllBones() {
    for (const b of Object.values(bones)) {
      b.rotation.set(0, 0, 0, "XYZ");
    }
    const hips = getBone("Hips");
    if (hips) hips.position.set(0, baseHipsY, 2.076);
  }

  // Subtle finger curl so hands look graceful and natural (not stiff flat paddles)
  function curlFingers(amount = 0.28) {
    const fingers = ["Index", "Middle", "Ring", "Pinky"];
    for (const side of ["Left", "Right"]) {
      const s = side === "Left" ? 1 : -1;
      for (const f of fingers) {
        setRot(`${side}Hand${f}1`, 0, 0, -s * amount * 0.75);
        setRot(`${side}Hand${f}2`, 0, 0, -s * amount * 1.15);
        setRot(`${side}Hand${f}3`, 0, 0, -s * amount * 0.85);
      }
      setRot(`${side}HandThumb1`, 0.25, -s * 0.25, -s * 0.15);
      setRot(`${side}HandThumb2`, 0, -s * 0.2, 0);
    }
  }

  // Exact FK-calibrated bone-space poses for Xbot (local +Z = front, LeftArm = +X, RightArm = -X)
  function applyPose(poseId = "neutral") {
    currentPose = poseId;
    if (!modelRoot) return;
    resetAllBones();

    if (poseId === "hips") {
      // Hands on Hips (confident editorial stance — elbows cleanly out, hands on iliac crest)
      setRot("Spine", -0.03, 0, 0);
      setRot("Spine1", -0.02, 0, 0);
      setRot("Head", 0.03, 0, 0);

      setRot("LeftShoulder", 0, 0, 0.08);
      setRot("LeftArm", 0.56, -0.68, -0.60);
      setRot("LeftForeArm", 0, -1.44, -0.65);
      setRot("LeftHand", 0.10, -0.15, 0.35);

      setRot("RightShoulder", 0, 0, -0.08);
      setRot("RightArm", 0.56, 0.68, 0.60);
      setRot("RightForeArm", 0, 1.44, 0.65);
      setRot("RightHand", 0.10, 0.15, -0.35);

      setRot("LeftUpLeg", -0.02, 0.08, 0.075);
      setRot("RightUpLeg", -0.02, -0.08, -0.075);
      setRot("LeftFoot", 0.02, 0, -0.07);
      setRot("RightFoot", 0.02, 0, 0.07);
      curlFingers(0.32);
    } else if (poseId === "crossed") {
      // Arms Crossed across lower chest (anatomical elbow flexion, right forearm cleanly layered over left)
      setRot("Spine", -0.02, 0, 0);
      setRot("Spine1", 0.02, 0, 0);
      setRot("Head", 0.02, 0, 0);

      // Left arm tucked underneath across mid-chest
      setRot("LeftShoulder", 0, -0.10, -0.04);
      setRot("LeftArm", 0.08, -1.16, -1.00);
      setRot("LeftForeArm", 0, -1.68, -0.05);
      setRot("LeftHand", 0, -0.15, 0.10);

      // Right arm folded cleanly slightly higher & forward over left forearm
      setRot("RightShoulder", 0, 0.10, 0.04);
      setRot("RightArm", -0.16, 1.16, 1.10);
      setRot("RightForeArm", 0, 1.68, 0.05);
      setRot("RightHand", 0, 0.15, -0.10);

      setRot("LeftUpLeg", 0, 0.07, 0.06);
      setRot("RightUpLeg", 0, -0.07, -0.06);
      setRot("LeftFoot", 0, 0, -0.05);
      setRot("RightFoot", 0, 0, 0.05);
      curlFingers(0.24);
    } else if (poseId === "contrapposto") {
      // Classic Contrapposto fashion stance (weight on straight right leg, relaxed left knee forward, S-curve torso)
      const hips = getBone("Hips");
      if (hips) hips.position.set(-3.2, baseHipsY - 0.4, 2.076);
      setRot("Hips", 0.02, -0.14, -0.11);
      setRot("Spine", -0.02, 0.08, 0.08);
      setRot("Spine1", 0, 0.06, 0.06);
      setRot("Spine2", 0, 0.04, 0.04);
      setRot("Neck", 0.02, -0.04, -0.04);
      setRot("Head", 0.03, -0.08, -0.06);

      // Weight-bearing right leg straight
      setRot("RightUpLeg", 0.02, -0.04, 0.10);
      setRot("RightLeg", 0.02, 0, 0);
      setRot("RightFoot", -0.02, 0, -0.01);

      // Relaxed left leg gently forward & slightly outward, heel softly lifted
      setRot("LeftUpLeg", -0.28, 0.14, 0.22);
      setRot("LeftLeg", 0.46, 0, 0);
      setRot("LeftFoot", 0.10, 0, -0.06);

      // Natural graceful editorial arms
      setRot("LeftShoulder", 0, 0, -0.06);
      setRot("LeftArm", -0.04, -0.04, -1.28);
      setRot("LeftForeArm", 0, -0.22, 0.04);
      setRot("LeftHand", 0, 0, -0.08);

      setRot("RightShoulder", 0, 0, 0.06);
      setRot("RightArm", 0.04, 0.04, 1.32);
      setRot("RightForeArm", 0, 0.20, -0.04);
      setRot("RightHand", 0, 0, 0.08);
      curlFingers(0.32);
    } else {
      // Standing at Attention (차렷 자세 — upright spine, straight arms cleanly at sides, feet neatly together)
      setRot("Spine", -0.01, 0, 0);
      setRot("Spine1", 0.01, 0, 0);
      setRot("Head", 0, 0, 0);

      setRot("LeftShoulder", 0, 0, -0.04);
      setRot("LeftArm", -0.04, 0, -1.44);
      setRot("LeftForeArm", 0, -0.08, 0.02);
      setRot("LeftHand", 0, 0, -0.04);

      setRot("RightShoulder", 0, 0, 0.04);
      setRot("RightArm", -0.04, 0, 1.44);
      setRot("RightForeArm", 0, 0.08, -0.02);
      setRot("RightHand", 0, 0, 0.04);

      setRot("LeftUpLeg", 0, 0.04, -0.015);
      setRot("RightUpLeg", 0, -0.04, 0.015);
      setRot("LeftFoot", 0, 0.05, 0.015);
      setRot("RightFoot", 0, -0.05, -0.015);
      curlFingers(0.18);
    }

    modelRoot.updateMatrixWorld(true);
    if (soleOffset !== null) {
      const minFootY = getLowestFootWorldY();
      if (isFinite(minFootY)) {
        modelRoot.position.y += 0.05 + soleOffset - minFootY;
        modelRoot.updateMatrixWorld(true);
      }
    }
  }

  function mountGLTF(gltf) {
    modelRoot = gltf.scene;
    // Rotate 180° around Y so Xbot's local +Z front faces our camera at -Z!
    modelRoot.rotation.y = Math.PI;
    modelRoot.scale.setScalar(1.18);

    modelRoot.traverse((obj) => {
      if (obj.isBone) {
        bones[obj.name] = obj;
      }
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mName = (obj.material?.name || "").toLowerCase();
        obj.material = mName.includes("joint") ? clayJointMat : clayBodyMat;
      }
    });

    const hips = getBone("Hips");
    if (hips) baseHipsY = hips.position.y;

    root.add(modelRoot);
    const savedPose = currentPose;
    applyPose("neutral");

    // Snap feet cleanly onto top of studio pedestal (y = 0.05) and record sole bone offset
    modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelRoot);
    if (isFinite(box.min.y)) {
      modelRoot.position.y += 0.05 - box.min.y;
      modelRoot.updateMatrixWorld(true);
    }
    const neutralMinFootY = getLowestFootWorldY();
    if (isFinite(neutralMinFootY)) {
      soleOffset = neutralMinFootY - 0.05;
    }

    if (savedPose !== "neutral") {
      applyPose(savedPose);
    }
    onReady?.();
  }

  const loader = new GLTFLoader();
  loader.load(
    XBOT_LOCAL_URL,
    mountGLTF,
    undefined,
    () => {
      loader.load(XBOT_CDN_URL, mountGLTF, undefined, () => {});
    }
  );

  return { group: root, applyPose };
}

function createPerfumeSubject() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.52, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x1e2128, roughness: 0.45, metalness: 0.15 })
  );
  base.position.y = 0.26;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const bottle = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 1.24, 0.54),
    new THREE.MeshPhysicalMaterial({
      color: 0xdff6f0,
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    })
  );
  bottle.position.y = 1.15;
  bottle.castShadow = true;
  bottle.receiveShadow = true;
  g.add(bottle);

  const label = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.44, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe6b450, roughness: 0.35, metalness: 0.72 })
  );
  label.position.set(0, 1.18, -0.275);
  g.add(label);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.20, 0.34, 32),
    new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.2, metalness: 0.85 })
  );
  cap.position.y = 1.94;
  cap.castShadow = true;
  g.add(cap);
  return g;
}

function createSphereSubject() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.82, 0.32, 48),
    new THREE.MeshStandardMaterial({ color: 0x22252d, roughness: 0.6, metalness: 0.12 })
  );
  base.position.y = 0.16;
  base.receiveShadow = true;
  g.add(base);

  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.86, 48, 36),
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.55, metalness: 0.08 })
  );
  orb.position.y = 1.38;
  orb.castShadow = true;
  orb.receiveShadow = true;
  g.add(orb);

  const marker = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 32),
    new THREE.MeshBasicMaterial({ color: 0xe2f855 })
  );
  marker.position.set(0, 1.38, -0.865);
  marker.rotation.y = Math.PI;
  g.add(marker);
  return g;
}

function createCustomPhotoStand() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.28, 0.82),
    new THREE.MeshStandardMaterial({ color: 0x22252d, roughness: 0.55, metalness: 0.15 })
  );
  base.position.y = 0.14;
  base.receiveShadow = true;
  g.add(base);

  const frontMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.8 });
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xe2f855, transparent: true, opacity: 0.5 });

  const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.0), frontMat);
  frontPlane.position.set(0, 1.32, -0.015);
  frontPlane.rotation.y = Math.PI;
  frontPlane.castShadow = true;
  g.add(frontPlane);

  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.0), backMat);
  backPlane.position.set(0, 1.32, 0.015);
  g.add(backPlane);

  const border = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.82, 2.02, 0.04)),
    frameMat
  );
  border.position.set(0, 1.32, 0);
  g.add(border);

  let currentTex = null;
  function setImage(img) {
    if (currentTex) {
      currentTex.dispose();
      currentTex = null;
    }
    if (!img || !img.naturalWidth) return;
    const aspect = Math.max(0.55, Math.min(1.85, img.naturalWidth / img.naturalHeight));
    const h = 2.05;
    const w = h * aspect;
    frontPlane.geometry.dispose();
    backPlane.geometry.dispose();
    border.geometry.dispose();
    frontPlane.geometry = new THREE.PlaneGeometry(w, h);
    backPlane.geometry = new THREE.PlaneGeometry(w, h);
    border.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.04));

    currentTex = new THREE.Texture(img);
    currentTex.colorSpace = THREE.SRGBColorSpace;
    currentTex.needsUpdate = true;
    frontMat.map = currentTex;
    frontMat.needsUpdate = true;
  }

  return { group: g, setImage };
}

function createStudioGL(glCanvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true
    });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(glCanvas.width, glCanvas.height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111319);
  scene.fog = new THREE.Fog(0x111319, 14, 34);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xf6f8fc, 0x22252e, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
  keyLight.position.set(3.8, 7.2, -5.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -5;
  keyLight.shadow.camera.right = 5;
  keyLight.shadow.camera.top = 5;
  keyLight.shadow.camera.bottom = -5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.65);
  fillLight.position.set(-4.5, 4.2, -3.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xe2f855, 0.40);
  rimLight.position.set(0.8, 4.8, 5.2);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 64),
    new THREE.MeshStandardMaterial({ color: 0x13161d, roughness: 0.92, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(28, 28, 0x3b4232, 0x232730);
  grid.position.y = 0.004;
  grid.material.transparent = true;
  grid.material.opacity = 0.58;
  scene.add(grid);

  const orbitRing = new THREE.Mesh(
    new THREE.RingGeometry(1.38, 1.41, 64),
    new THREE.MeshBasicMaterial({ color: 0xe2f855, side: THREE.DoubleSide, transparent: true, opacity: 0.34 })
  );
  orbitRing.rotation.x = -Math.PI / 2;
  orbitRing.position.y = 0.008;
  scene.add(orbitRing);

  const PILLAR_SPECS = [
    [-4.8, 2.2, 4.5, 1.1, 4.4, 1.1],
    [4.8, 2.6, 4.5, 1.1, 5.2, 1.1],
    [-6.6, 1.7, 0.8, 0.9, 3.4, 0.9],
    [6.6, 1.9, 0.8, 0.9, 3.8, 0.9],
    [-3.2, 3.1, 8.2, 1.4, 6.2, 1.4],
    [3.2, 2.8, 8.2, 1.4, 5.6, 1.4],
    [0.0, 3.6, 10.5, 1.8, 7.2, 1.5],
    [-5.0, 1.3, -4.2, 0.8, 2.6, 0.8],
    [5.0, 1.3, -4.2, 0.8, 2.6, 0.8]
  ];
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.85, metalness: 0.06 });
  const pillarEdgeMat = new THREE.LineBasicMaterial({ color: 0xe2f855, transparent: true, opacity: 0.22 });
  for (const [px, py, pz, sx, sy, sz] of PILLAR_SPECS) {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    const mesh = new THREE.Mesh(geo, pillarMat);
    mesh.position.set(-px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), pillarEdgeMat);
    mesh.add(edges);
  }

  let ready = false;
  const mannequin = createRiggedMannequin(() => {
    ready = true;
    window.dispatchEvent(new Event("cineprompt-mannequin-ready"));
  });
  const product = createPerfumeSubject();
  const sphere = createSphereSubject();
  const photoStand = createCustomPhotoStand();

  scene.add(mannequin.group);
  scene.add(product);
  scene.add(sphere);
  scene.add(photoStand.group);

  product.visible = false;
  sphere.visible = false;
  photoStand.group.visible = false;

  const camera = new THREE.PerspectiveCamera(42, glCanvas.width / glCanvas.height, 0.1, 100);
  const lookTarget = new THREE.Vector3();

  function setSubject(id) {
    mannequin.group.visible = id === "human";
    product.visible = id === "product";
    sphere.visible = id === "sphere";
    photoStand.group.visible = id === "custom";
  }

  function setPose(poseId) {
    mannequin.applyPose(poseId);
  }

  function setCustomImage(img) {
    photoStand.setImage(img);
  }

  function renderPose(pose) {
    camera.position.set(-pose.pos[0], pose.pos[1], pose.pos[2]);
    lookTarget.set(-pose.target[0], pose.target[1], pose.target[2]);
    if (Math.abs(camera.fov - pose.fov) > 0.05) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    const dy = Math.abs(lookTarget.y - camera.position.y);
    const dXZ = Math.hypot(lookTarget.x - camera.position.x, lookTarget.z - camera.position.z);
    if (dXZ < 0.05 && dy > 0.1) {
      camera.up.set(0, 0, 1);
    } else {
      camera.up.set(0, 1, 0);
    }
    camera.lookAt(lookTarget);
    if (pose.roll) camera.rotateZ(-pose.roll);
    renderer.render(scene, camera);
  }

  function setRenderSize(w, h, pixelRatio) {
    if (typeof pixelRatio === "number") renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  return {
    isReady: () => ready,
    getCanvas: () => glCanvas,
    getPixelRatio: () => renderer.getPixelRatio(),
    setRenderSize,
    setSubject,
    setPose,
    setCustomImage,
    renderPose,
    dispose() {
      pmrem.dispose();
      envTex.dispose();
      renderer.dispose();
    }
  };
}

window.CINEPROMPT_GL = { create: createStudioGL };
window.dispatchEvent(new Event("cineprompt-gl-ready"));
