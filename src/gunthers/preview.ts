/**
 * `?focus` dev preview: the line-up rendered close-up by a private renderer on top of the page,
 * because the stub game owns the main camera. `?cam=x,y,z,tx,ty,tz` overrides the framing.
 * Not used in normal play.
 */
import * as THREE from 'three';

export interface Preview { camera: THREE.PerspectiveCamera; render(): void }

export function createPreview(content: THREE.Object3D): Preview {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const el = renderer.domElement;
  el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5';
  document.body.appendChild(el);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe3f2);
  scene.fog = new THREE.Fog(0xbfe3f2, 30, 90);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x8a8f98 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground, new THREE.HemisphereLight(0xffffff, 0x777788, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(6, 12, 8); sun.castShadow = true;
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14; sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, content);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  const v = (new URLSearchParams(location.search).get('cam') ?? '0,2.2,8.5,0,1.1,0').split(',').map(Number);
  camera.position.set(v[0], v[1], v[2]);
  camera.lookAt(v[3], v[4], v[5]);
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  (window as unknown as { __gunthersInfo: () => unknown }).__gunthersInfo = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  return { camera, render: () => renderer.render(scene, camera) };
}
