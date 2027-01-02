import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// Articulated studio figure. Coordinates are centimetres in a neutral T-pose.
function buildStudioFigure(body, joint) {
  const model = new THREE.Group();
  model.rotation.y = Math.PI;
  model.scale.setScalar(0.0118);
  const bones = {};
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const visor = new THREE.MeshStandardMaterial({ color: 0x303944, roughness: 0.32, metalness: 0.2 });
  function bone(parent, name, x, y, z = 0) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    bones[name] = b;
    return b;
  }
  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function oval(parent, mat, x, y, z, w, h, d) {
    const mesh = part(parent, sphere, mat, x, y, z);
    mesh.scale.set(w, h, d);
    return mesh;
  }
  function shell(parent, profile, depth, rotation = 0) {
    const curve = new THREE.SplineCurve(profile.map(([y, r]) => new THREE.Vector2(r, y)));
    const geometry = new THREE.LatheGeometry(curve.getPoints(24), 24);
    const mesh = part(parent, geometry, body, 0, 0, 0);
    mesh.rotation.z = rotation;
    mesh.scale.z = depth;
  }
  const hips = bone(model, "Hips", 0, 99, 2);
  oval(hips, body, 0, 2, -1, 15.6, 11.4, 10.8);
  const waist = bone(hips, "Spine", 0, 9);
  oval(waist, joint, 0, 4, 0, 11.6, 9, 8.8);
  const spine = bone(waist, "Spine1", 0, 8);
  shell(spine, [[-2,0],[-1,10],[2,12.6],[15,16.2],[23,18],[28,16],[31,7],[32,0]], 0.63);
  const chest = bone(spine, "Spine2", 0, 22);
  const neck = bone(chest, "Neck", 0, 9);
  oval(neck, joint, 0, 3, 0, 5.4, 7.5, 5.4);
  const head = bone(neck, "Head", 0, 7, 0.8);
  shell(head, [[-1,0],[0,4],[5,7.4],[12,9.1],[18,8.2],[22,5.3],[23.5,0]], 1.11);
  oval(head, visor, 0, 11, 8.5, 6.6, 2.1, 2.25);
  oval(head, body, 0, 7.3, 9, 1.45, 2.3, 2);
  for (const side of ["Left", "Right"]) {
    const s = side === "Left" ? 1 : -1;
    const shoulder = bone(chest, side + "Shoulder", s * 7, 3);
    const arm = bone(shoulder, side + "Arm", s * 12, 0);
    oval(arm, joint, 0, 0, 0, 6, 6, 6);
    shell(arm, [[2,0],[3,5],[8,5.7],[18,5.1],[28,3.9],[29,0]], 0.94, -s * Math.PI / 2);
    const fore = bone(arm, side + "ForeArm", s * 31, 0);
    oval(fore, joint, 0, 0, 0, 3.85, 3.85, 3.85);
    shell(fore, [[1,0],[2,3.6],[7,4.55],[19,3.45],[25,2.65],[26,0]], 0.93, -s * Math.PI / 2);
    const hand = bone(fore, side + "Hand", s * 27, 0);
    oval(hand, joint, 0, 0, 0, 2.7, 2.7, 2.7);
    oval(hand, body, s * 5, 0, 0, 5.8, 2, 4.1);
    for (const [i, finger] of ["Index","Middle","Ring","Pinky"].entries()) {
      let parent = hand;
      for (let j = 1; j <= 3; j++) {
        const len = [2.45,2.7,2.4,1.92][i];
        parent = bone(parent, side + "Hand" + finger + j, s * (j === 1 ? 9 : len), 0, j === 1 ? 2.55 - i * 1.7 : 0);
        oval(parent, body, s * len / 2, 0, 0, len * 0.76, 0.79, 0.8);
      }
    }
    const thumb = bone(hand, side + "HandThumb1", 3 * s, -0.6, 3);
    oval(thumb, body, 1.6 * s, 0, 0.7, 2.8, 1.3, 1.4);
    oval(bone(thumb, side + "HandThumb2", 3 * s, 0, 1.6), body, 1.5 * s, 0, 0, 2.55, 1.1, 1.1);
    const thigh = bone(hips, side + "UpLeg", s * 8.6, -3);
    oval(thigh, joint, 0, 0, 0, 7.1, 7.1, 7.1);
    shell(thigh, [[-42,0],[-41,5.3],[-31,6.2],[-16,8.5],[-7,8.1],[-4,6.2],[-3,0]], 1.11);
    const leg = bone(thigh, side + "Leg", 0, -44);
    oval(leg, joint, 0, 0, 0, 5.1, 5.1, 5.4);
    shell(leg, [[-42,0],[-41,3.6],[-29,4.1],[-13,6.25],[-5,5.4],[-3,4.7],[-2,0]], 1.04);
    const foot = bone(leg, side + "Foot", 0, -44);
    oval(foot, joint, 0, 0, 0, 3.7, 3.7, 3.7);
    oval(foot, body, 0, -3.7, 5.5, 5.25, 4.3, 12.2);
    bone(foot, side + "ToeBase", 0, 0, 15);
  }
  return { model, bones };
}

function createRiggedMannequin(onReady, opts = {}) {
  const withPlinth = opts.withPlinth !== false;
  const root = new THREE.Group();

  if (withPlinth) {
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
  }

  // Clean matte light-gray porcelain clay materials (matching classic artist figure-drawing mannequin)
  const clayBodyMat = new THREE.MeshStandardMaterial({
    color: opts.clayColor ?? 0xdcdfe5,
    roughness: 0.72,
    metalness: 0.02
  });
  const clayJointMat = new THREE.MeshStandardMaterial({
    color: opts.jointColor ?? 0xb2b7c2,
    roughness: 0.80,
    metalness: 0.04
  });

  const groundY = withPlinth ? 0.05 : 0.0;
  const { model: modelRoot, bones } = buildStudioFigure(clayBodyMat, clayJointMat);
  const baseHipsY = bones.Hips.position.y;
  let soleOffset = null;
  const tmpVec = new THREE.Vector3();
  let currentPose = opts.initialPose || "neutral";

  const CLIP_NAMES = ["agree", "headShake", "idle", "run", "sad_pose", "sneak_pose", "walk"];
  let activeMotionId = "none";

  function getBone(shortName) {
    return bones[shortName];
  }

  function setRot(name, x = 0, y = 0, z = 0) {
    const b = getBone(name);
    if (b) b.rotation.set(x, y, z, "XYZ");
  }

  function getLowestBoneY(names) {
    let minY = Infinity;
    for (const n of names) {
      const b = getBone(n);
      if (b) {
        b.getWorldPosition(tmpVec);
        // Measure in the figure's frame so elevated or resized extras keep their footing.
        root.worldToLocal(tmpVec);
        if (tmpVec.y < minY) minY = tmpVec.y;
      }
    }
    return minY;
  }

  function getLowestFootY() {
    return getLowestBoneY(["LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"]);
  }

  const EXTRA_POSES = {
    "power-stance": {
      bones: {
        Spine: [-0.03, 0, 0], Head: [-0.02, 0, 0],
        LeftUpLeg: [-0.02, 0.08, 0.22], RightUpLeg: [-0.02, -0.08, -0.22],
        LeftFoot: [0, 0.05, -0.18], RightFoot: [0, -0.05, 0.18],
        LeftArm: [0, 0, -1.30], LeftForeArm: [0, -0.15, 0],
        RightArm: [0, 0, 1.30], RightForeArm: [0, 0.15, 0]
      },
      curls: 0.28
    },
    "runway-walk": {
      bones: {
        Spine: [0.03, 0.08, 0], Head: [-0.02, -0.06, 0],
        LeftUpLeg: [-0.42, 0.04, 0.02], LeftLeg: [0.16, 0, 0], LeftFoot: [0.08, 0, 0],
        RightUpLeg: [0.36, -0.04, -0.02], RightLeg: [0.32, 0, 0], RightFoot: [0.22, 0, 0],
        LeftArm: [0.15, -0.24, -1.36], LeftForeArm: [0, -0.28, 0],
        RightArm: [-0.15, 0.30, 1.36], RightForeArm: [0, 0.42, 0]
      },
      curls: 0.22
    },
    "look-back": {
      bones: {
        Hips: [0, 0.68, 0], Spine: [-0.02, 0.45, 0], Spine1: [0, 0.42, 0],
        Neck: [-0.04, 0.45, 0], Head: [-0.04, 0.55, 0],
        LeftArm: [0.05, 0.10, -1.38], LeftForeArm: [0, -0.18, 0],
        RightArm: [0.35, 0.55, 0.72], RightForeArm: [0, 1.35, 0.50],
        LeftUpLeg: [0, 0.06, 0.05], RightUpLeg: [0, -0.06, -0.05]
      },
      curls: 0.26
    },
    "hand-pocket": {
      hipsX: -2.2, hipsYDelta: -0.4,
      bones: {
        Hips: [0.02, -0.10, -0.06], Spine: [-0.02, 0.08, 0.05], Head: [0.04, -0.10, -0.04],
        RightUpLeg: [0.02, -0.04, 0.08], LeftUpLeg: [-0.18, 0.10, 0.16], LeftLeg: [0.28, 0, 0],
        RightArm: [0.38, 0.52, 0.68], RightForeArm: [0, 1.38, 0.55], RightHand: [0.1, 0.1, -0.25],
        LeftArm: [-0.04, 0, -1.36], LeftForeArm: [0, -0.18, 0]
      },
      curls: 0.28
    },
    "wave": {
      bones: {
        Spine: [-0.03, -0.08, -0.04], Head: [-0.06, 0.12, 0],
        LeftArm: [-0.04, 0, -1.38], LeftForeArm: [0, -0.25, 0],
        RightArm: [0.15, 0.25, -0.82], RightForeArm: [0, 1.48, 0.15], RightHand: [0, 0, -0.15],
        LeftUpLeg: [0, 0.05, 0.05], RightUpLeg: [0, -0.05, -0.05]
      },
      curls: 0.12
    },
    "point-forward": {
      bones: {
        Spine: [0.04, -0.18, 0], Head: [-0.04, 0.16, 0],
        RightArm: [0, 1.48, 0.04], RightForeArm: [0, 0.08, 0],
        LeftArm: [-0.04, 0, -1.38], LeftForeArm: [0, -0.18, 0],
        LeftUpLeg: [-0.12, 0.06, 0.08], RightUpLeg: [0.10, -0.06, -0.08]
      },
      curls: 0.30
    },
    "hands-behind": {
      bones: {
        Spine: [-0.04, 0, 0], Head: [-0.02, 0, 0],
        LeftArm: [-0.22, 0.52, -1.26], LeftForeArm: [0, -1.08, -0.15],
        RightArm: [-0.22, -0.52, 1.26], RightForeArm: [0, 1.08, 0.15],
        LeftUpLeg: [0, 0.04, 0.04], RightUpLeg: [0, -0.04, -0.04]
      },
      curls: 0.24
    },
    "stretch-up": {
      bones: {
        Spine: [-0.08, 0, 0], Head: [-0.22, 0, 0],
        LeftArm: [0.22, -0.15, 0.68], LeftForeArm: [0, -0.35, 0],
        RightArm: [0.22, 0.15, -0.68], RightForeArm: [0, 0.35, 0],
        LeftUpLeg: [0, 0.05, 0.08], RightUpLeg: [0, -0.05, -0.08]
      },
      curls: 0.16
    },
    "thinking": {
      bones: {
        Spine: [0.04, -0.06, 0], Head: [0.15, -0.08, -0.06],
        LeftShoulder: [0, -0.10, -0.04], LeftArm: [0.12, -1.02, -1.06], LeftForeArm: [0, -1.58, 0.08],
        RightArm: [0.32, 0.86, 0.84], RightForeArm: [0, 2.08, 0.08], RightHand: [0.18, 0, -0.18],
        LeftUpLeg: [0, 0.04, 0.05], RightUpLeg: [0, -0.04, -0.05]
      },
      curls: 0.28
    },
    "hero-landing": {
      hipsYDelta: -42, groundMode: "floor",
      bones: {
        Spine: [0.46, 0.12, 0], Spine1: [0.18, 0.06, 0], Head: [-0.36, -0.12, 0],
        LeftUpLeg: [-1.42, 0.22, 0.20], LeftLeg: [1.52, 0, 0],
        RightUpLeg: [0.28, -0.12, -0.12], RightLeg: [1.62, 0, 0],
        RightArm: [0.30, 0.88, 1.10], RightForeArm: [0, 0.22, 0],
        LeftArm: [-0.22, 0.45, -0.78], LeftForeArm: [0, -0.35, 0]
      },
      curls: 0.35
    },
    "sprint": {
      bones: {
        Spine: [0.26, 0.14, 0], Spine1: [0.10, 0.10, 0], Head: [-0.22, -0.18, 0],
        LeftUpLeg: [-0.95, 0, 0.04], LeftLeg: [1.35, 0, 0], LeftFoot: [0.25, 0, 0],
        RightUpLeg: [0.68, 0, -0.04], RightLeg: [0.85, 0, 0], RightFoot: [0.30, 0, 0],
        RightArm: [0.42, 0.92, 1.18], RightForeArm: [0, 1.55, 0],
        LeftArm: [-0.20, -0.52, -1.18], LeftForeArm: [0, -1.35, 0]
      },
      curls: 0.42
    },
    "kneel": {
      hipsYDelta: -44, groundMode: "floor",
      bones: {
        Spine: [0.08, 0, 0], Head: [-0.04, 0, 0],
        LeftUpLeg: [-1.45, 0.08, 0.10], LeftLeg: [1.48, 0, 0],
        RightUpLeg: [-0.10, -0.04, -0.08], RightLeg: [1.68, 0, 0],
        LeftArm: [0.18, -0.35, -1.16], LeftForeArm: [0, -1.05, 0],
        RightArm: [0.02, 0.10, 1.34], RightForeArm: [0, 0.25, 0]
      },
      curls: 0.26
    },
    "floor-sit": {
      hipsYDelta: -78, groundMode: "floor",
      bones: {
        Spine: [-0.08, 0, 0], Head: [0.04, 0.08, 0],
        LeftUpLeg: [-1.42, 0.22, 0.20], LeftLeg: [0.42, 0, 0],
        RightUpLeg: [-1.42, -0.22, -0.20], RightLeg: [0.95, 0, 0],
        LeftArm: [-0.35, 0.25, -1.12], LeftForeArm: [0, -0.22, 0],
        RightArm: [0.22, 0.45, 1.12], RightForeArm: [0, 0.88, 0]
      },
      curls: 0.26
    },
    "boxing-guard": {
      bones: {
        Spine: [0.14, -0.32, 0], Head: [-0.08, 0.30, 0],
        LeftUpLeg: [-0.28, 0.12, 0.12], LeftLeg: [0.32, 0, 0],
        RightUpLeg: [0.32, -0.14, -0.14], RightLeg: [0.25, 0, 0],
        LeftArm: [0.35, -1.15, -0.95], LeftForeArm: [0, -1.95, 0],
        RightArm: [0.35, 1.25, 0.95], RightForeArm: [0, 2.05, 0]
      },
      curls: 0.55
    },
    "reclining": {
      hipsYDelta: -76, groundMode: "floor",
      bones: {
        Hips: [-1.34, 0, 0], Spine: [0.22, 0, 0], Spine1: [0.14, 0, 0], Head: [0.32, 0.12, 0],
        LeftUpLeg: [-0.36, 0.08, 0.10], LeftLeg: [0.68, 0, 0],
        RightUpLeg: [-0.14, -0.06, -0.08], RightLeg: [0.18, 0, 0],
        LeftArm: [0.25, -0.32, -1.16], LeftForeArm: [0, -0.45, 0],
        RightArm: [0.22, 0.22, 1.05], RightForeArm: [0, 1.25, 0]
      },
      curls: 0.22
    }
  };

  function resetAllBones() {
    for (const b of Object.values(bones)) {
      b.rotation.set(0, 0, 0, "XYZ");
    }
    const hips = getBone("Hips");
    if (hips) hips.position.set(0, baseHipsY, 2);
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

  // Local bone-space poses (local +Z = front, LeftArm = +X, RightArm = -X)
  function applyPose(poseId = "neutral") {
    currentPose = poseId;
    activeMotionId = "none";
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
    } else if (poseId === "sitting") {
      // Seated pose for dining/cafe table & cockpit staging
      const hips = getBone("Hips");
      if (hips) hips.position.set(0, baseHipsY - 40, 2);
      setRot("Spine", -0.05, 0, 0);
      setRot("Spine1", 0.02, 0, 0);
      setRot("Head", 0.02, 0, 0);

      setRot("LeftUpLeg", -1.46, 0.05, 0.04);
      setRot("LeftLeg", 1.46, 0, 0);
      setRot("LeftFoot", 0.0, 0, 0);

      setRot("RightUpLeg", -1.46, -0.05, -0.04);
      setRot("RightLeg", 1.46, 0, 0);
      setRot("RightFoot", 0.0, 0, 0);

      setRot("LeftShoulder", 0, 0, -0.04);
      setRot("LeftArm", 0.32, -0.35, -1.16);
      setRot("LeftForeArm", -0.35, -0.95, -0.22);
      setRot("LeftHand", 0, -0.1, 0.05);

      setRot("RightShoulder", 0, 0, 0.04);
      setRot("RightArm", 0.32, 0.35, 1.16);
      setRot("RightForeArm", -0.35, 0.95, 0.22);
      setRot("RightHand", 0, 0.1, -0.05);
      curlFingers(0.30);
    } else if (EXTRA_POSES[poseId]) {
      const def = EXTRA_POSES[poseId];
      if (def.hipsYDelta || def.hipsX) {
        const hips = getBone("Hips");
        if (hips) hips.position.set(def.hipsX || 0, baseHipsY + (def.hipsYDelta || 0), 2.076);
      }
      for (const [bName, rot] of Object.entries(def.bones)) {
        setRot(bName, rot[0], rot[1], rot[2]);
      }
      curlFingers(def.curls ?? 0.26);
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
      const def = EXTRA_POSES[poseId];
      if (def?.groundMode === "floor") {
        const minBodyY = getLowestBoneY([
          "Hips", "Spine", "Spine2", "Head",
          "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg",
          "LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"
        ]);
        if (isFinite(minBodyY)) {
          modelRoot.position.y += (groundY + 0.075) - minBodyY;
          modelRoot.updateMatrixWorld(true);
        }
      } else {
        const minFootY = getLowestFootY();
        if (isFinite(minFootY)) {
          modelRoot.position.y += groundY + soleOffset - minFootY;
          modelRoot.updateMatrixWorld(true);
        }
      }
    }
  }

  const motionBones = Object.values(bones);
  let elapsed = 0;
  let fadeDuration = 0;
  let startRotations = [];
  const startHips = new THREE.Vector3();
  function setMotion(motionId = "none", fadeSec = 0.35) {
    const nextId = CLIP_NAMES.includes(motionId) ? motionId : "none";
    if (nextId === "none") {
      applyPose(currentPose);
      return;
    }
    startRotations = motionBones.map((b) => b.quaternion.clone());
    startHips.copy(bones.Hips.position);
    fadeDuration = Math.max(0, fadeSec);
    elapsed = 0;
    activeMotionId = nextId;
    updateMotion(0);
  }

  function updateMotion(dt = 0) {
    if (activeMotionId === "none") return;
    elapsed += dt;
    const running = activeMotionId === "run";
    const walking = activeMotionId === "walk";
    const sneak = activeMotionId === "sneak_pose";
    const sad = activeMotionId === "sad_pose";
    const phase = elapsed * Math.PI * 2 * (running ? 1.48 : walking ? 0.94 : 0.29);
    const breath = Math.sin(elapsed * 1.95);
    const stride = (running ? 0.85 : walking ? 0.47 : 0) * Math.sin(phase);
    resetAllBones();
    curlFingers(running ? 0.92 : 0.27);
    setRot("Hips", 0, -0.15 * stride, 0.035 * Math.cos(phase));
    setRot("Spine", (running ? 0.24 : sneak ? 0.42 : sad ? 0.18 : 0.025) + 0.016 * breath, 0.3 * stride, 0);
    setRot("Head", activeMotionId === "agree" ? 0.24 * Math.sin(elapsed * 6) : sad ? 0.47 : sneak ? -0.25 : -0.02,
      activeMotionId === "headShake" ? 0.48 * Math.sin(elapsed * 6) : -0.13 * stride, 0);
    for (const side of ["Left", "Right"]) {
      const sign = side === "Left" ? 1 : -1;
      const swing = sign * stride;
      const knee = (running ? 1.45 : walking ? 0.63 : 0) * Math.max(0, sign * Math.cos(phase));
      const crouch = sneak ? 0.72 : running ? 0.19 : 0.06;
      setRot(side + "UpLeg", -swing - crouch - knee * 0.28, 0, sign * 0.04);
      setRot(side + "Leg", 2 * crouch + knee, 0, 0);
      setRot(side + "Foot", -crouch - knee * 0.48 + swing * 0.65, 0, -sign * 0.04);
      setRot(side + "Arm", swing + (running ? 0.69 : 0.08), 0, -sign * (1.42 - breath * 0.025));
      setRot(side + "ForeArm", 0, -sign * (running ? 1.47 : sneak ? 1.05 : 0.23 - 0.2 * swing), 0);
    }
    const t = fadeDuration ? Math.min(1, elapsed / fadeDuration) : 1;
    if (t < 1) {
      const blend = 1 - t * t * (3 - 2 * t);
      motionBones.forEach((b, i) => b.quaternion.slerp(startRotations[i], blend));
      bones.Hips.position.lerp(startHips, blend);
    }
    const flight = running ? 0.045 * Math.max(0, Math.abs(Math.sin(phase)) - 0.45) : 0;
    modelRoot.position.y += groundY + soleOffset - getLowestFootY() + flight;
  }

  root.add(modelRoot);
  const savedPose = currentPose;
  applyPose("neutral");
  const box = new THREE.Box3().setFromObject(modelRoot);
  modelRoot.position.y += groundY - box.min.y;
  soleOffset = getLowestFootY() - groundY;
  applyPose(savedPose);
  queueMicrotask(() => onReady?.());

  function getOpenPose2D(cam, width, height) {
    if (!root.visible) return null;
    root.updateMatrixWorld(true);
    const projectWorld = (wp) => {
      const p = wp.clone().project(cam);
      if (!isFinite(p.x) || !isFinite(p.y) || p.z < -1 || p.z > 1) return null;
      return { x: (p.x * 0.5 + 0.5) * width, y: (-p.y * 0.5 + 0.5) * height };
    };
    const bonePos = (name) => {
      const b = getBone(name);
      if (!b) return null;
      const wp = new THREE.Vector3();
      b.getWorldPosition(wp);
      return wp;
    };
    const headBone = getBone("Head");
    const headLocal = (lx, ly, lz) => {
      if (!headBone) return null;
      const v = new THREE.Vector3(lx, ly, lz);
      headBone.localToWorld(v);
      return v;
    };

    // COCO-18 OpenPose order:
    // 0:Nose, 1:Neck, 2:RShoulder, 3:RElbow, 4:RWrist,
    // 5:LShoulder, 6:LElbow, 7:LWrist, 8:RHip, 9:RKnee,
    // 10:RAnkle, 11:LHip, 12:LKnee, 13:LAnkle,
    // 14:REye, 15:LEye, 16:REar, 17:LEar
    const raw = [
      headLocal(0, 7.5, 11.5) || bonePos("Head"),
      bonePos("Neck"),
      bonePos("RightArm"),
      bonePos("RightForeArm"),
      bonePos("RightHand"),
      bonePos("LeftArm"),
      bonePos("LeftForeArm"),
      bonePos("LeftHand"),
      bonePos("RightUpLeg"),
      bonePos("RightLeg"),
      bonePos("RightFoot"),
      bonePos("LeftUpLeg"),
      bonePos("LeftLeg"),
      bonePos("LeftFoot"),
      headLocal(-3.6, 10.8, 10.0),
      headLocal(3.6, 10.8, 10.0),
      headLocal(-7.8, 9.6, 1.8),
      headLocal(7.8, 9.6, 1.8),
    ];
    return raw.map((wp) => (wp ? projectWorld(wp) : null));
  }

  return {
    group: root,
    applyPose,
    getPose: () => currentPose,
    setMotion,
    getMotion: () => activeMotionId,
    updateMotion,
    getOpenPose2D
  };
}

function createCarProp() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xcbd2dd, roughness: 0.48, metalness: 0.18 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.16, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.72, metalness: 0.15 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6eaf0, roughness: 0.25, metalness: 0.85 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f });

  // Sculpted sports sedan side profile in YZ plane (nose at -Z = -2.15, tail at +Z = +2.15)
  const s = new THREE.Shape();
  s.moveTo(-2.12, 0.24);
  s.lineTo(-2.14, 0.56);
  s.quadraticCurveTo(-2.02, 0.78, -1.35, 0.84);
  s.lineTo(-0.74, 0.90);
  s.quadraticCurveTo(-0.35, 1.32, 0.05, 1.34);
  s.lineTo(0.88, 1.32);
  s.quadraticCurveTo(1.52, 1.04, 1.98, 0.92);
  s.lineTo(2.12, 0.82);
  s.lineTo(2.14, 0.26);
  s.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(s, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 4
  });
  // ExtrudeGeometry extrudes along +Z from 2D XY; rotate Y by +PI/2 so shape +X -> +Z, shape +Y -> +Y, depth along -X
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(0.83, 0, 0);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // Dark cabin windshield + side window insert
  const cabGeo = new THREE.BoxGeometry(1.52, 0.36, 1.88);
  const cab = new THREE.Mesh(cabGeo, glassMat);
  cab.position.set(0, 1.07, 0.18);
  g.add(cab);

  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 4.30), trimMat);
  hoodStripe.position.set(0, 0.22, 0);
  hoodStripe.castShadow = true;
  g.add(hoodStripe);

  // Front headlights (-Z) & rear tail bar (+Z)
  for (const sx of [-0.58, 0.58]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.06), headMat);
    hl.position.set(sx, 0.62, -2.14);
    g.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.05), tailMat);
  tailBar.position.set(0, 0.72, 2.13);
  g.add(tailBar);

  // 4 wheels resting squarely on y = 0 (radius 0.34 -> center y = 0.34)
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.26, 20);
  hubGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.86, -1.32], [0.86, -1.32], [-0.86, 1.32], [0.86, 1.32]]) {
    const tire = new THREE.Mesh(tireGeo, trimMat);
    tire.position.set(wx, 0.34, wz);
    tire.castShadow = true;
    tire.receiveShadow = true;
    g.add(tire);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.position.set(wx, 0.34, wz);
    g.add(hub);
  }
  return g;
}

function createPlaneProp() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.42, metalness: 0.22 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.18, metalness: 0.70 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a303c, roughness: 0.65, metalness: 0.25 });

  // Streamlined fuselage lathe (nose at -Z = -2.35, tail at +Z = +2.35)
  const pts = [
    new THREE.Vector2(0.0, 2.35),
    new THREE.Vector2(0.14, 2.05),
    new THREE.Vector2(0.30, 1.45),
    new THREE.Vector2(0.35, 0.60),
    new THREE.Vector2(0.35, -1.10),
    new THREE.Vector2(0.26, -1.85),
    new THREE.Vector2(0.11, -2.30),
    new THREE.Vector2(0.0, -2.35),
  ];
  const fuseGeo = new THREE.LatheGeometry(pts, 28);
  fuseGeo.rotateX(Math.PI / 2);
  const fuse = new THREE.Mesh(fuseGeo, bodyMat);
  fuse.position.y = 0.68;
  fuse.castShadow = true;
  fuse.receiveShadow = true;
  g.add(fuse);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), glassMat);
  canopy.scale.set(0.95, 0.72, 1.85);
  canopy.position.set(0, 0.88, -1.48);
  g.add(canopy);

  // Swept main wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.55);
  wingShape.lineTo(2.45, 0.65);
  wingShape.lineTo(2.45, 0.98);
  wingShape.lineTo(0, 0.50);
  wingShape.lineTo(-2.45, 0.98);
  wingShape.lineTo(-2.45, 0.65);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2
  });
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, bodyMat);
  wings.position.set(0, 0.64, -0.15);
  wings.castShadow = true;
  wings.receiveShadow = true;
  g.add(wings);

  // Horizontal tail stabilizers + Vertical tail fin
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.56), bodyMat);
  hTail.position.set(0, 0.70, 2.02);
  hTail.castShadow = true;
  g.add(hTail);

  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(0.75, 0);
  vTailShape.lineTo(0.88, 0.96);
  vTailShape.lineTo(0.45, 0.96);
  vTailShape.closePath();
  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 });
  vTailGeo.rotateY(-Math.PI / 2);
  vTailGeo.translate(0.03, 0, 0);
  const vTail = new THREE.Mesh(vTailGeo, trimMat);
  vTail.position.set(0, 0.72, 1.50);
  vTail.castShadow = true;
  g.add(vTail);

  // Twin under-wing jet nacelles + simple landing struts touching y = 0
  const podGeo = new THREE.CylinderGeometry(0.15, 0.13, 0.78, 20);
  podGeo.rotateX(Math.PI / 2);
  for (const sx of [-1.02, 1.02]) {
    const pod = new THREE.Mesh(podGeo, trimMat);
    pod.position.set(sx, 0.44, -0.12);
    pod.castShadow = true;
    g.add(pod);
  }
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [gx, gz] of [[0, -1.55], [-0.52, 0.32], [0.52, 0.32]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), trimMat);
    strut.position.set(gx, 0.28, gz);
    g.add(strut);
    const w = new THREE.Mesh(wheelGeo, trimMat);
    w.position.set(gx, 0.11, gz);
    w.castShadow = true;
    g.add(w);
  }
  return g;
}

function createBoatProp() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xd4dae3, roughness: 0.42, metalness: 0.15 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x9aa2b0, roughness: 0.65, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x151a24, roughness: 0.14, metalness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x252a34, roughness: 0.68, metalness: 0.2 });

  // Sleek pointed V-bow hull top-down shape extruded vertically (bow at -Z = -2.35, stern at +Z = +2.25)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -2.35);
  hullShape.quadraticCurveTo(0.84, -1.20, 0.84, 0.60);
  hullShape.lineTo(0.76, 2.25);
  hullShape.lineTo(-0.76, 2.25);
  hullShape.lineTo(-0.84, 0.60);
  hullShape.quadraticCurveTo(-0.84, -1.20, 0, -2.35);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.64;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Waterline display plinth
  const keel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 3.6), darkMat);
  keel.position.set(0, 0.04, 0.1);
  keel.receiveShadow = true;
  g.add(keel);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 3.15), deckMat);
  deck.position.set(0, 0.72, 0.35);
  g.add(deck);

  // Streamlined yacht cabin + tinted bridge windshield
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.54, 1.68), hullMat);
  cabin.position.set(0, 0.98, 0.12);
  cabin.castShadow = true;
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.65), glassMat);
  windshield.position.set(0, 1.06, -0.45);
  windshield.rotation.x = -0.35;
  g.add(windshield);

  // Radar arch & mast
  const arch = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.12), darkMat);
  arch.position.set(0, 1.38, 0.62);
  arch.castShadow = true;
  g.add(arch);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.62, 10), hullMat);
  mast.position.set(0, 1.72, 0.62);
  g.add(mast);
  return g;
}

function createChairMesh(matSeat, matLeg) {
  const ch = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.46), matSeat);
  seat.position.y = 0.46;
  seat.castShadow = true;
  seat.receiveShadow = true;
  ch.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.05), matSeat);
  back.position.set(0, 0.70, 0.20);
  back.castShadow = true;
  ch.add(back);
  for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.44, 10), matLeg);
    leg.position.set(lx, 0.22, lz);
    leg.castShadow = true;
    ch.add(leg);
  }
  return ch;
}

function createTableProp() {
  const g = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 0.56, metalness: 0.08 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2c313b, roughness: 0.62, metalness: 0.25 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.04, 28), legMat);
  base.position.y = 0.02;
  base.receiveShadow = true;
  g.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 16), legMat);
  post.position.y = 0.38;
  post.castShadow = true;
  g.add(post);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.60, 0.06, 36), topMat);
  top.position.y = 0.76;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Two matte coffee mugs on the table
  for (const [mx, mz] of [[-0.22, -0.08], [0.20, 0.12]]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.11, 14), topMat);
    cup.position.set(mx, 0.845, mz);
    cup.castShadow = true;
    g.add(cup);
  }

  // Two cafe chairs facing the table
  const c1 = createChairMesh(topMat, legMat);
  c1.position.set(-0.78, 0, 0);
  c1.rotation.y = -Math.PI / 2;
  g.add(c1);
  const c2 = createChairMesh(topMat, legMat);
  c2.position.set(0.78, 0, 0);
  c2.rotation.y = Math.PI / 2;
  g.add(c2);
  return g;
}

function createDiningProp() {
  const g = new THREE.Group();
  const woodClay = new THREE.MeshStandardMaterial({ color: 0xd7d2c8, roughness: 0.64, metalness: 0.04 });
  const seatClay = new THREE.MeshStandardMaterial({ color: 0xc5cbd6, roughness: 0.70, metalness: 0.05 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x282d36, roughness: 0.68, metalness: 0.18 });

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.07, 1.02), woodClay);
  top.position.y = 0.76;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  for (const [lx, lz] of [[-0.84, -0.40], [0.84, -0.40], [-0.84, 0.40], [0.84, 0.40]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.73, 12), legMat);
    leg.position.set(lx, 0.365, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  // Centerpiece plates/bowl
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.10, 0.09, 24), seatClay);
  bowl.position.set(0, 0.84, 0);
  bowl.castShadow = true;
  g.add(bowl);

  // 4 dining chairs (2 along front/back + 2 at ends)
  const placements = [
    [-0.46, -0.70, Math.PI],
    [0.46, -0.70, Math.PI],
    [-0.46, 0.70, 0],
    [0.46, 0.70, 0]
  ];
  for (const [cx, cz, ry] of placements) {
    const ch = createChairMesh(seatClay, legMat);
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    g.add(ch);
  }
  return g;
}

function createPropInstance(spec, onAssetReady) {
  if (spec.type === "mannequin") {
    const mq = createRiggedMannequin(onAssetReady, {
      withPlinth: false,
      clayColor: spec.tintIndex % 2 === 1 ? 0xcad3e0 : 0xe2ddd4,
      jointColor: 0x9aa3b2,
      initialPose: spec.pose || "neutral"
    });
    return {
      group: mq.group,
      setPose: (p) => mq.applyPose(p || "neutral"),
      getPose: () => mq.getPose(),
      setMotion: (m, fadeSec = 0.35) => mq.setMotion?.(m || "none", fadeSec),
      getMotion: () => mq.getMotion?.() || "none",
      updateMotion: (dt) => mq.updateMotion?.(dt),
      getOpenPose2D: mq.getOpenPose2D,
    };
  }
  let g;
  if (spec.type === "car") g = createCarProp();
  else if (spec.type === "plane") g = createPlaneProp();
  else if (spec.type === "boat") g = createBoatProp();
  else if (spec.type === "dining") g = createDiningProp();
  else g = createTableProp();
  return { group: g, setPose: null, getPose: null };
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
  scene.fog = new THREE.Fog(0x111319, 28, 72);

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
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.65);
  fillLight.position.set(-4.5, 4.2, -3.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xe2f855, 0.40);
  rimLight.position.set(0.8, 4.8, 5.2);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 96),
    new THREE.MeshStandardMaterial({ color: 0x13161d, roughness: 0.92, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(44, 44, 0x3b4232, 0x232730);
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

  const propsGroup = new THREE.Group();
  scene.add(propsGroup);
  const propMap = new Map();
  let exportMode = false;
  let lastHeroState = { x: 0, z: 0, rotDeg: 0 };
  let lastSelectedUid = null;
  let lastPropSpecs = [];

  mannequin.group.userData.propUid = "__hero__";
  product.userData.propUid = "__hero__";
  sphere.userData.propUid = "__hero__";

  const selectionGroup = new THREE.Group();
  const selectionRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.80, 48),
    new THREE.MeshBasicMaterial({ color: 0xe2f855, side: THREE.DoubleSide, transparent: true, opacity: 0.84 })
  );
  selectionRingMesh.rotation.x = -Math.PI / 2;
  selectionGroup.add(selectionRingMesh);

  // Sharp forward-facing direction indicator on the floor ring (-Z = front)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.24);
  arrowShape.lineTo(-0.15, -0.06);
  arrowShape.lineTo(0.15, -0.06);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  arrowGeo.rotateX(-Math.PI / 2);
  const selectionArrow = new THREE.Mesh(
    arrowGeo,
    new THREE.MeshBasicMaterial({ color: 0xe2f855, side: THREE.DoubleSide, transparent: true, opacity: 0.94 })
  );
  selectionArrow.position.set(0, 0.002, -0.90);
  selectionGroup.add(selectionArrow);

  selectionGroup.position.y = 0.016;
  selectionGroup.visible = false;
  scene.add(selectionGroup);

  function updateSelectionRing() {
    if (exportMode || !lastSelectedUid) {
      selectionGroup.visible = false;
      return;
    }
    if (lastSelectedUid === "__hero__") {
      selectionGroup.position.set(-(Number(lastHeroState.x) || 0), 0.016, Number(lastHeroState.z) || 0);
      selectionGroup.rotation.y = -((Number(lastHeroState.rotDeg) || 0) * Math.PI) / 180;
      selectionGroup.scale.setScalar(0.90);
      selectionGroup.visible = true;
      return;
    }
    const sel = lastPropSpecs.find((p) => p.uid === lastSelectedUid);
    if (!sel) {
      selectionGroup.visible = false;
      return;
    }
    const sc = Math.max(0.35, Math.min(2.2, Number(sel.scale) || 1));
    const rScale = sel.type === "mannequin" ? 0.85 : 1.45;
    selectionGroup.position.set(-(Number(sel.x) || 0), 0.016, Number(sel.z) || 0);
    selectionGroup.rotation.y = -((Number(sel.rotDeg) || 0) * Math.PI) / 180;
    selectionGroup.scale.setScalar(sc * rScale);
    selectionGroup.visible = true;
  }

  function setHeroTransform({ x = 0, z = 0, rotDeg = 0 } = {}) {
    lastHeroState = { x: Number(x) || 0, z: Number(z) || 0, rotDeg: Number(rotDeg) || 0 };
    const radY = -(lastHeroState.rotDeg * Math.PI) / 180;
    mannequin.group.position.set(-lastHeroState.x, 0, lastHeroState.z);
    mannequin.group.rotation.y = radY;
    product.position.set(-lastHeroState.x, 0, lastHeroState.z);
    product.rotation.y = radY;
    sphere.position.set(-lastHeroState.x, 0, lastHeroState.z);
    sphere.rotation.y = radY;
    updateSelectionRing();
  }

  function disposeObjectTree(obj) {
    if (!obj) return;
    obj.traverse?.((node) => {
      if (node.geometry && typeof node.geometry.dispose === "function") {
        node.geometry.dispose();
      }
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (mat && typeof mat.dispose === "function") mat.dispose();
        }
      }
    });
  }

  function setProps(propSpecs = [], selectedUid = null) {
    const list = Array.isArray(propSpecs) ? propSpecs : [];
    lastPropSpecs = list;
    lastSelectedUid = selectedUid;
    const activeIds = new Set(list.map((p) => p.uid));
    for (const [uid, entry] of propMap.entries()) {
      if (!activeIds.has(uid)) {
        propsGroup.remove(entry.instance.group);
        disposeObjectTree(entry.instance.group);
        propMap.delete(uid);
      }
    }

    list.forEach((spec, idx) => {
      let entry = propMap.get(spec.uid);
      if (!entry || entry.type !== spec.type) {
        if (entry) {
          propsGroup.remove(entry.instance.group);
          disposeObjectTree(entry.instance.group);
        }
        const instance = createPropInstance({ ...spec, tintIndex: idx }, () => {
          window.dispatchEvent(new Event("cineprompt-mannequin-ready"));
        });
        instance.group.userData.propUid = spec.uid;
        entry = { type: spec.type, instance };
        propMap.set(spec.uid, entry);
        propsGroup.add(instance.group);
      }
      const grp = entry.instance.group;
      grp.userData.propUid = spec.uid;
      grp.position.set(-(Number(spec.x) || 0), Math.max(0, Number(spec.y) || 0), Number(spec.z) || 0);
      grp.rotation.y = -((Number(spec.rotDeg) || 0) * Math.PI) / 180;
      const sc = Math.max(0.35, Math.min(2.2, Number(spec.scale) || 1));
      grp.scale.setScalar(sc);
      const nextMotion = spec.motion || "none";
      const nextPose = spec.pose || "neutral";
      if (entry.type === "mannequin" && entry.instance.setMotion && entry.appliedMotion !== nextMotion) {
        entry.appliedMotion = nextMotion;
        entry.instance.setMotion(nextMotion);
        if (nextMotion === "none" && entry.instance.setPose) {
          entry.appliedPose = nextPose;
          entry.instance.setPose(nextPose);
        }
      } else if (entry.instance.setPose && spec.pose && entry.appliedPose !== nextPose && nextMotion === "none") {
        entry.appliedPose = nextPose;
        entry.instance.setPose(nextPose);
      }
    });

    updateSelectionRing();
  }

  function setExportMode(active) {
    exportMode = Boolean(active);
    updateSelectionRing();
  }

  const camera = new THREE.PerspectiveCamera(42, glCanvas.width / glCanvas.height, 0.1, 160);
  const lookTarget = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitVec = new THREE.Vector3();

  function pickStageObject(ndcX, ndcY) {
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const targets = [...propsGroup.children];
    if (mannequin.group.visible) targets.push(mannequin.group);
    else if (product.visible) targets.push(product);
    else if (sphere.visible) targets.push(sphere);

    const hits = raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let cur = h.object;
      while (cur) {
        if (cur.userData && cur.userData.propUid) {
          return { uid: cur.userData.propUid, point: { x: -h.point.x, y: h.point.y, z: h.point.z } };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  function raycastFloor(ndcX, ndcY, planeY = 0) {
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    floorPlane.constant = -(Number(planeY) || 0);
    if (raycaster.ray.intersectPlane(floorPlane, hitVec)) {
      return { x: -hitVec.x, z: hitVec.z };
    }
    return null;
  }

  function setSubject(id) {
    mannequin.group.visible = id === "human";
    product.visible = id === "product";
    sphere.visible = id === "sphere";
    photoStand.group.visible = id === "custom";
  }

  function setPose(poseId) {
    mannequin.applyPose(poseId);
  }

  function setMotion(motionId, fadeSec = 0.35) {
    mannequin.setMotion?.(motionId || "none", fadeSec);
  }

  function stepMotion(dt = 0) {
    if (!dt || dt <= 0) return;
    mannequin.updateMotion?.(dt);
    propMap.forEach((entry) => {
      if (entry && entry.type === "mannequin") {
        entry.instance?.updateMotion?.(dt);
      }
    });
  }

  function setCustomImage(img) {
    photoStand.setImage(img);
  }

  const tmpSize = new THREE.Vector2();

  function applyCameraPose(pose) {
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
  }

  function renderPose(pose) {
    renderer.setScissorTest(false);
    renderer.getSize(tmpSize);
    const w = Math.max(1, tmpSize.x);
    const h = Math.max(1, tmpSize.y);
    const fullAspect = w / h;
    if (Math.abs(camera.aspect - fullAspect) > 0.001) {
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
    }
    renderer.setViewport(0, 0, w, h);
    applyCameraPose(pose);
    renderer.render(scene, camera);
  }

  function renderDualPose(poseA, poseB, layout = "side", wipeRatio = 0.5) {
    renderer.getSize(tmpSize);
    const w = Math.max(2, tmpSize.x);
    const h = Math.max(2, tmpSize.y);
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setScissorTest(true);

    if (layout === "wipe") {
      const splitX = Math.max(1, Math.min(w - 1, Math.round(w * wipeRatio)));
      const fullAspect = w / h;
      if (Math.abs(camera.aspect - fullAspect) > 0.001) {
        camera.aspect = fullAspect;
        camera.updateProjectionMatrix();
      }
      // Left: CAM A
      renderer.setViewport(0, 0, w, h);
      renderer.setScissor(0, 0, splitX, h);
      applyCameraPose(poseA);
      renderer.clear();
      renderer.render(scene, camera);

      // Right: CAM B
      renderer.setViewport(0, 0, w, h);
      renderer.setScissor(splitX, 0, w - splitX, h);
      applyCameraPose(poseB);
      renderer.clear();
      renderer.render(scene, camera);
    } else {
      const halfW = Math.floor(w / 2);
      const rightW = w - halfW;
      // Left half: CAM A
      camera.aspect = halfW / h;
      camera.updateProjectionMatrix();
      renderer.setViewport(0, 0, halfW, h);
      renderer.setScissor(0, 0, halfW, h);
      applyCameraPose(poseA);
      renderer.clear();
      renderer.render(scene, camera);

      // Right half: CAM B
      camera.aspect = rightW / h;
      camera.updateProjectionMatrix();
      renderer.setViewport(halfW, 0, rightW, h);
      renderer.setScissor(halfW, 0, rightW, h);
      applyCameraPose(poseB);
      renderer.clear();
      renderer.render(scene, camera);

      // Restore full aspect
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    renderer.autoClear = prevAutoClear;
  }

  function setRenderSize(w, h, pixelRatio) {
    if (typeof pixelRatio === "number") renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function renderDepthMap(pose, outW = 1280, outH = 720, brightness = 1, invert = false) {
    const prevOverride = scene.overrideMaterial;
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevGridVis = grid.visible;
    const prevOrbitVis = orbitRing.visible;
    const prevSelVis = selectionGroup.visible;
    const prevNear = camera.near;
    const prevFar = camera.far;
    const prevAspect = camera.aspect;
    const prevPr = renderer.getPixelRatio();
    renderer.getSize(tmpSize);
    const prevW = Math.max(1, tmpSize.x);
    const prevH = Math.max(1, tmpSize.y);

    // Map view distance before 8-bit quantization. Keep the same curve across frames
    // and leave black for the background, with nearer surfaces always brighter.
    const depthMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        focusDistance: { value: 1 },
        exposure: { value: brightness },
        inverted: { value: invert },
      },
      fragmentShader: `
        uniform float focusDistance;
        uniform float exposure;
        uniform bool inverted;
        void main() {
          float relativeDepth = 1.0 / (gl_FragCoord.w * focusDistance);
          float gray = 0.5 - atan(5.0 * (relativeDepth - 1.1)) / 3.14159265;
          gray = clamp(gray * exposure, 0.0, 1.0);
          gl_FragColor = vec4(vec3(inverted ? 1.0 - gray : gray), 1.0);
        }
      `,
    });
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d");

    try {
      renderer.setPixelRatio(1);
      renderer.setSize(outW, outH, false);
      camera.aspect = outW / Math.max(1, outH);
      applyCameraPose(pose);
      const camDist = camera.position.distanceTo(lookTarget);
      depthMat.uniforms.focusDistance.value = Math.max(camDist, 0.001);
      camera.near = Math.max(0.25, camDist * 0.25);
      camera.far = Math.max(6.5, camDist * 2.4);
      camera.updateProjectionMatrix();

      grid.visible = false;
      orbitRing.visible = false;
      selectionGroup.visible = false;
      scene.fog = null;
      scene.background = new THREE.Color(invert ? 0xffffff : 0x000000);
      scene.overrideMaterial = depthMat;

      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, outW, outH);
      renderer.render(scene, camera);

      outCtx.fillStyle = "#000000";
      outCtx.fillRect(0, 0, outW, outH);
      outCtx.drawImage(glCanvas, 0, 0, outW, outH);
      return outCanvas;
    } finally {
      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      scene.fog = prevFog;
      grid.visible = prevGridVis;
      orbitRing.visible = prevOrbitVis;
      selectionGroup.visible = prevSelVis;
      camera.near = prevNear;
      camera.far = prevFar;
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(prevPr);
      renderer.setSize(prevW, prevH, false);
      depthMat.dispose();
    }
  }

  function renderOpenPoseMap(pose, outW = 1280, outH = 720) {
    const prevAspect = camera.aspect;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext("2d");
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, outW, outH);

    // Official OpenPose BODY_18 limb pairs & RGB palette
    const LIMBS = [
      [1, 2, "#ff0000"], [1, 5, "#ff5500"], [2, 3, "#ffaa00"], [3, 4, "#ffff00"],
      [5, 6, "#aaff00"], [6, 7, "#55ff00"], [1, 8, "#00ff00"], [8, 9, "#00ff55"],
      [9, 10, "#00ffaa"], [1, 11, "#00ffff"], [11, 12, "#00aaff"], [12, 13, "#0055ff"],
      [1, 0, "#0000ff"], [0, 14, "#5500ff"], [14, 16, "#aa00ff"], [0, 15, "#ff00ff"],
      [15, 17, "#ff00aa"]
    ];
    const KP_COLORS = [
      "#ff0000", "#ff5500", "#ffaa00", "#ffff00", "#aaff00", "#55ff00",
      "#00ff00", "#00ff55", "#00ffaa", "#00ffff", "#00aaff", "#0055ff",
      "#0000ff", "#5500ff", "#aa00ff", "#ff00ff", "#ff00aa", "#ff0055"
    ];

    try {
      camera.aspect = outW / Math.max(1, outH);
      camera.updateProjectionMatrix();
      applyCameraPose(pose);
      camera.updateMatrixWorld(true);

      const skeletons = [];
      if (mannequin.group.visible && typeof mannequin.getOpenPose2D === "function") {
        const kps = mannequin.getOpenPose2D(camera, outW, outH);
        if (kps) skeletons.push(kps);
      }
      propMap.forEach((entry) => {
        if (entry?.type === "mannequin" && typeof entry.instance?.getOpenPose2D === "function") {
          const kps = entry.instance.getOpenPose2D(camera, outW, outH);
          if (kps) skeletons.push(kps);
        }
      });

      const limbW = Math.max(5, Math.round(outH * 0.011));
      const dotR = Math.max(4, Math.round(outH * 0.008));

      for (const kps of skeletons) {
        ctx.lineCap = "round";
        ctx.lineWidth = limbW;
        for (const [iA, iB, color] of LIMBS) {
          const a = kps[iA];
          const b = kps[iB];
          if (!a || !b) continue;
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        for (let i = 0; i < kps.length; i += 1) {
          const pt = kps[i];
          if (!pt) continue;
          ctx.fillStyle = KP_COLORS[i] || "#ffffff";
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return outCanvas;
    } finally {
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
    }
  }

  return {
    isReady: () => ready,
    getCanvas: () => glCanvas,
    getPixelRatio: () => renderer.getPixelRatio(),
    setRenderSize,
    setSubject,
    setPose,
    setMotion,
    stepMotion,
    setProps,
    setHeroTransform,
    pickStageObject,
    raycastFloor,
    setExportMode,
    setCustomImage,
    renderPose,
    renderDualPose,
    renderDepthMap,
    renderOpenPoseMap,
    dispose() {
      pmrem.dispose();
      envTex.dispose();
      renderer.dispose();
    }
  };
}

window.CINEPROMPT_GL = { create: createStudioGL };
window.dispatchEvent(new Event("cineprompt-gl-ready"));
