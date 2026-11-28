export interface ProceduralMesh {
  attributes: {
    POSITION: { value: Float32Array; size: 3 };
    NORMAL: { value: Float32Array; size: 3 };
  };
}

function computeFaceNormal(
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number]
): [number, number, number] {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];

  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];

  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;

  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

/**
 * Genera una baliza 3D facetada (cono invertido + corona superior)
 * orientada en el eje Z (altura en Deck.gl) con altura total normalizada [0..2.2].
 */
export function create3DBeaconMesh(sides = 6): ProceduralMesh {
  const triangles: Array<[[number, number, number], [number, number, number], [number, number, number]]> = [];

  const bottomTip: [number, number, number] = [0, 0, 0];
  const topTip: [number, number, number] = [0, 0, 2.2];
  const midZ = 1.45;
  const radius = 0.72;

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const p0: [number, number, number] = [Math.cos(a0) * radius, Math.sin(a0) * radius, midZ];
    const p1: [number, number, number] = [Math.cos(a1) * radius, Math.sin(a1) * radius, midZ];

    // Pirámide inferior (punta hacia el mapa)
    triangles.push([bottomTip, p1, p0]);
    // Corona superior facetada
    triangles.push([topTip, p0, p1]);
  }

  const vertexCount = triangles.length * 3;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);

  triangles.forEach(([a, b, c], tIdx) => {
    const n = computeFaceNormal(a, b, c);
    const verts = [a, b, c];
    verts.forEach((v, vIdx) => {
      const offset = (tIdx * 3 + vIdx) * 3;
      positions[offset] = v[0];
      positions[offset + 1] = v[1];
      positions[offset + 2] = v[2];

      normals[offset] = n[0];
      normals[offset + 1] = n[1];
      normals[offset + 2] = n[2];
    });
  });

  return {
    attributes: {
      POSITION: { value: positions, size: 3 },
      NORMAL: { value: normals, size: 3 },
    },
  };
}