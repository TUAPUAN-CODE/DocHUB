import * as THREE from 'three';
import type { Room, View } from './model';

const FOV = 26;
/** The camera of the layout: where it stands for a view, what is under a pixel, which pixel a point has. Needs no graphics card (the film uses it too). */
export function createEye(view: View) {
  const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 1500), dir = new THREE.Vector3(), ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), V3 = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); let W = 1, H = 1;
  cam.up.set(0, 0, 1);
  const aim = () => {
    view.el = Math.min(1.553, Math.max(.12, view.el)); view.d = Math.min(1.2e7, Math.max(5, view.d)); view.x = Math.min(214, Math.max(-22, view.x)); view.y = Math.min(114, Math.max(-47, view.y));
    dir.set(-Math.sin(view.az) * Math.cos(view.el), -Math.cos(view.az) * Math.cos(view.el), Math.sin(view.el)); cam.position.set(view.x, view.y, view.z).addScaledVector(dir, view.d); cam.lookAt(view.x, view.y, view.z); if (view.roll) cam.rotateZ(view.roll); cam.near = Math.max(.3, view.d * .02); cam.far = view.d * 1.4 + 4200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  return {
    cam, aim,
    size(w: number, h: number) { W = Math.max(1, w); H = Math.max(1, h); cam.aspect = W / H; },
    /** the point on the floor under a pixel (null above the horizon) */
    ground(px: number, py: number): [number, number] | null { aim(); ray.setFromCamera(V2.set(px / W * 2 - 1, 1 - py / H * 2), cam); return ray.ray.intersectPlane(plane, V3) ? [V3.x, V3.y] : null; },
    /** pixel of a point; null when behind the camera */
    project(x: number, y: number, z: number): [number, number] | null { V3.set(x, y, z).project(cam); return V3.z > 1 ? null : [(V3.x + 1) / 2 * W, (1 - V3.y) / 2 * H]; },
    /** a view that shows a rectangle of the floor */
    frame([, x0, y0, x1, y1]: Room, el = .8, az = view.az): View {
      const c = Math.cos(az), s = Math.sin(az), w = x1 - x0, l = y1 - y0, a = Math.abs(w * c) + Math.abs(l * s), b = (Math.abs(w * s) + Math.abs(l * c)) * Math.sin(el) + 3 * Math.cos(el), t = Math.tan(FOV * Math.PI / 360) * 2;
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 0, az, el, d: Math.max(b / t, a / t / (W / H)) * 1.12 + (Math.abs(w * s) + Math.abs(l * c)) * Math.cos(el) / 2 };
    },
  };
}
