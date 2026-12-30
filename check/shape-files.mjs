// Small files of shapes for the checks, each made here byte by byte: a plate with a post on it and a pin beside it, 60 by 40 by 26.
import { crc32 } from "node:zlib";

/* A block from one corner to the other: its eight corners and twelve triangles, facing outwards. */
const block = ([x, y, z], [a, b, c]) => ({ at: [[x, y, z], [a, y, z], [a, b, z], [x, b, z], [x, y, c], [a, y, c], [a, b, c], [x, b, c]], faces: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]] });
const PARTS = [["Base plate", block([0, 0, 0], [60, 40, 6]), [0.85, 0.35, 0.2]], ["Post", block([5, 10, 6], [25, 30, 26]), [0.2, 0.5, 0.85]], ["", block([40, 15, 6], [50, 25, 12]), [0.9, 0.8, 0.2]]];

/* A glb stands on y and counts in metres. `more` changes its text before it is written. */
export function glb(more = (json) => json) {
  const bin = [], accessors = [], bufferViews = [];
  const put = (typed, type, componentType, about) => { const byteOffset = bin.reduce((n, b) => n + b.length, 0); bin.push(Buffer.from(typed.buffer)); bufferViews.push({ buffer: 0, byteOffset, byteLength: typed.byteLength }); return accessors.push({ bufferView: bufferViews.length - 1, componentType, type, ...about }) - 1; };
  const meshes = PARTS.map(([, { at, faces }], i) => {
    const points = at.map(([x, y, z]) => [x / 1000, z / 1000, -y / 1000]), of = (f) => [0, 1, 2].map((k) => f(...points.map((p) => p[k])));
    return { primitives: [{ attributes: { POSITION: put(new Float32Array(points.flat()), "VEC3", 5126, { count: 8, min: of(Math.min).map(Math.fround), max: of(Math.max).map(Math.fround) }) }, indices: put(new Uint32Array(faces.flat()), "SCALAR", 5125, { count: 36 }), material: i }] };
  });
  const json = more({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0, 1, 2] }], nodes: PARTS.map(([name], mesh) => ({ ...(name ? { name } : {}), mesh })), meshes, accessors, bufferViews, buffers: [{ byteLength: bin.reduce((n, b) => n + b.length, 0) }],
    materials: PARTS.map(([, , [r, g, b]]) => ({ pbrMetallicRoughness: { baseColorFactor: [r, g, b, 1], metallicFactor: 1 } })),
  });
  const text = Buffer.from(JSON.stringify(json)), padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]), all = Buffer.concat(bin);
  const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([u32(0x46546c67, 2, 28 + padded.length + all.length, padded.length, 0x4e4f534a), padded, u32(all.length, 0x004e4942), all]);
}
/* With a picture on a surface, as Blender and others write them. */
export const pictured = () => glb((j) => { const picture = { index: 0 }; j.images = [{ bufferView: 0, mimeType: "image/png" }]; j.textures = [{ source: 0 }]; j.materials[0].pbrMetallicRoughness.baseColorTexture = picture; j.materials[0].normalTexture = picture; j.extensionsUsed = ["KHR_texture_transform"]; return j; });
export const packed = () => glb((j) => ({ ...j, extensionsUsed: ["KHR_draco_mesh_compression"], extensionsRequired: ["KHR_draco_mesh_compression"] }));

/* As flo2-cad writes one: binary, one body, and no word of its units. */
export function stl() {
  const corners = PARTS.flatMap(([, { at, faces }]) => faces.map((f) => f.map((i) => at[i]))), out = Buffer.alloc(84 + 50 * corners.length);
  out.writeUInt32LE(corners.length, 80);
  corners.forEach((t, i) => t.flat().forEach((n, k) => out.writeFloatLE(n, 84 + 50 * i + 12 + 4 * k)));
  return out;
}
/* A zip with nothing pressed together, holding a 3MF model in these units. */
export function threeMf(unit) {
  const objects = PARTS.map(([name, { at, faces }], i) => `<object id="${i + 1}" type="model"${name ? ` name="${name}"` : ""}><mesh><vertices>${at.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join("")}</vertices><triangles>${faces.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh></object>`).join("");
  const files = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    "3D/3dmodel.model": `<?xml version="1.0" encoding="UTF-8"?><model unit="${unit}" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>${objects}</resources><build>${PARTS.map((_, i) => `<item objectid="${i + 1}"/>`).join("")}</build></model>`,
  };
  const bodies = [], list = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), data = Buffer.from(text), about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); about.writeUInt16LE(33, 8); about.writeUInt32LE(crc32(data), 10); about.writeUInt32LE(data.length, 14); about.writeUInt32LE(data.length, 18); about.writeUInt16LE(n.length, 22);
    bodies.push(Buffer.from("PK\x03\x04", "latin1"), about, n, data);
    const where = Buffer.alloc(14); where.writeUInt32LE(at, 10);
    list.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), about, where, n);
    at += 30 + n.length + data.length;
  }
  const names = Buffer.concat(list), end = Buffer.alloc(18), count = Object.keys(files).length;
  end.writeUInt16LE(count, 4); end.writeUInt16LE(count, 6); end.writeUInt32LE(names.length, 8); end.writeUInt32LE(at, 12);
  return Buffer.concat([...bodies, names, Buffer.from("PK\x05\x06", "latin1"), end]);
}
