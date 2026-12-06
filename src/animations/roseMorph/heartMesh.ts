import * as THREE from 'three';

/**
 * Procedural 3D Heart mesh used as a morph target in rose-morph.
 */
export function createHeartMesh(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.35);
  shape.bezierCurveTo(0, 0.65, -0.5, 0.85, -0.8, 0.55);
  shape.bezierCurveTo(-1.15, 0.2, -0.95, -0.35, 0, -1.05);
  shape.bezierCurveTo(0.95, -0.35, 1.15, 0.2, 0.8, 0.55);
  shape.bezierCurveTo(0.5, 0.85, 0, 0.65, 0, 0.35);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 6,
    curveSegments: 32,
  });
  geometry.center();
  geometry.scale(1.15, 1.15, 1.15);

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xff2e63),
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0.15, 0);
  return mesh;
}
