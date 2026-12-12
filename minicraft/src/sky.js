import * as THREE from 'three';

const DAY_LEN = 600;
const COLORS = {
  day: new THREE.Color(0x87ceeb),
  dusk: new THREE.Color(0xf7a35c),
  night: new THREE.Color(0x070b1e)
};

function smooth(t, a, b) {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe066, fog: false })
    );
    this.moon = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ color: 0xdde4ff, fog: false })
    );
    scene.add(this.sun);
    scene.add(this.moon);
    const starPos = [];
    for (let i = 0; i < 260; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(46);
      if (v.y < 2) v.y = 2 + Math.random() * 8;
      starPos.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.22, fog: false, transparent: true, opacity: 0
    }));
    scene.add(this.stars);
    this.dayColor = new THREE.Color();
    this.tint = new THREE.Color();
  }

  update(scene, camPos, timeSec, blockMaterials) {
    const t = (timeSec % DAY_LEN) / DAY_LEN;
    const ang = t * Math.PI * 2 - Math.PI / 2;
    const sunH = Math.sin(ang);
    const dir = new THREE.Vector3(Math.cos(ang), sunH, Math.sin(ang) * 0.35).normalize();
    this.sun.position.copy(camPos).addScaledVector(dir, 44);
    this.sun.lookAt(camPos);
    this.moon.position.copy(camPos).addScaledVector(dir, -44);
    this.moon.lookAt(camPos);
    this.stars.position.set(camPos.x, 0, camPos.z);

    const nightF = smooth(-sunH + 0.12, 0, 0.35);
    const duskF = Math.max(0, 1 - Math.abs(sunH) / 0.3) * (1 - smooth(-sunH + 0.3, 0.3, 0.5));

    if (sunH >= 0) {
      this.dayColor.copy(COLORS.day).lerp(COLORS.dusk, duskF * 0.85);
    } else {
      this.dayColor.copy(COLORS.dusk).lerp(COLORS.night, nightF);
    }
    scene.background.copy(this.dayColor);
    if (scene.fog) scene.fog.color.copy(this.dayColor);
    this.stars.material.opacity = nightF * 0.9;
    this.sun.material.opacity = 1;
    this.sun.visible = sunH > -0.15;
    this.moon.visible = sunH < 0.15;

    this.tint.setScalar(1).lerp(new THREE.Color(0.22, 0.24, 0.38), nightF);
    if (duskF > 0) this.tint.lerp(new THREE.Color(1.02, 0.9, 0.82), duskF * 0.4);
    for (const m of blockMaterials) m.color.copy(this.tint);
    return nightF;
  }
}
