import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

export interface SampledSurface {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  count: number;
}

/**
 * Samples `count` points uniformly by surface area across all Meshes in `root`.
 * Reusable across any animation or morph target without mutating `root`.
 */
export function sampleObjectSurface(
  root: THREE.Object3D,
  count: number
): SampledSurface {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();

  const surfaces: {
    sampler: MeshSurfaceSampler;
    geometry: THREE.BufferGeometry;
    color: THREE.Color;
    hasVertexColors: boolean;
    area: number;
  }[] = [];

  let totalArea = 0;

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;

    let geometry = object.geometry.clone();
    if (geometry.index) {
      const original = geometry;
      geometry = geometry.toNonIndexed();
      original.dispose();
    }

    const transform = new THREE.Matrix4().multiplyMatrices(
      inverse,
      object.matrixWorld
    );
    geometry.applyMatrix4(transform);

    if (!geometry.hasAttribute('normal')) {
      geometry.computeVertexNormals();
    }

    const position = geometry.getAttribute('position');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();

    let area = 0;
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      area += ab.cross(ac).length() * 0.5;
    }

    if (area <= 0) {
      geometry.dispose();
      return;
    }

    const material = object.material as THREE.MeshStandardMaterial;
    const mesh = new THREE.Mesh(geometry, material);
    totalArea += area;

    surfaces.push({
      sampler: new MeshSurfaceSampler(mesh).build(),
      geometry,
      color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
      hasVertexColors:
        Boolean(material.vertexColors) && geometry.hasAttribute('color'),
      area: totalArea,
    });
  });

  if (!surfaces.length) {
    throw new Error('No mesh surfaces found to sample');
  }

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const position = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const vertexColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const pick = Math.random() * totalArea;
    let chosen = surfaces[surfaces.length - 1];
    for (const surface of surfaces) {
      if (pick <= surface.area) {
        chosen = surface;
        break;
      }
    }

    chosen.sampler.sample(position, normal, vertexColor);

    const i3 = i * 3;
    positions[i3] = position.x;
    positions[i3 + 1] = position.y;
    positions[i3 + 2] = position.z;

    normals[i3] = normal.x;
    normals[i3 + 1] = normal.y;
    normals[i3 + 2] = normal.z;

    const finalColor = chosen.hasVertexColors
      ? vertexColor.multiply(chosen.color)
      : chosen.color;
    colors[i3] = finalColor.r;
    colors[i3 + 1] = finalColor.g;
    colors[i3 + 2] = finalColor.b;
  }

  for (const surface of surfaces) {
    surface.geometry.dispose();
  }

  return { positions, normals, colors, count };
}
