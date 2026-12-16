import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

type Manifest = {
  nodes: { name: string; mesh: number }[]
  meshes: {
    primitives: { indices: number; attributes: Record<string, number>; material: number }[]
  }[]
  materials: { pbrMetallicRoughness: { baseColorTexture?: { index: number } } }[]
  accessors: { count: number }[]
  images: { name: string; bufferView: number }[]
}

function manifest(name: string): Manifest {
  const glb = readFileSync('public/assets/' + name + '.glb')
  expect(glb.toString('ascii', 0, 4)).toBe('glTF')
  expect(glb.readUInt32LE(8)).toBe(glb.length)
  return JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
}

test('station embeds both baked atlases and far models have a single draw with under 10% of the triangles', () => {
  const station = manifest('station')
  const geometry = (name: string) =>
    station.meshes[station.nodes.find((n) => n.name === name)!.mesh].primitives
  const triangles = (name: string) =>
    geometry(name).reduce((n, p) => n + station.accessors[p.indices].count / 3, 0)
  for (const name of ['Generator', 'Cargo']) {
    const far = name + 'Far'
    expect(station.images.find((tex) => tex.name === name + 'Atlas')?.bufferView).toBeDefined()
    expect(
      geometry(name).some(
        (p) => station.materials[p.material].pbrMetallicRoughness.baseColorTexture,
      ),
    ).toBeTruthy()
    expect(geometry(far)).toHaveLength(1)
    expect(geometry(far)[0].attributes.COLOR_0).toBeDefined()
    expect(triangles(far)).toBeLessThan(triangles(name) / 10)
  }
  expect(triangles('Airlock')).toBeGreaterThan(0)
  expect(triangles('Relay')).toBeGreaterThan(0)
  expect(manifest('field').nodes.map((n) => n.name)).toEqual(
    expect.arrayContaining([
      'M4',
      'Orbit',
      'Prism',
      'Spark',
      'Watcher',
      'Sentinel',
      'ArmL',
      'HipR',
      'KneeL',
      'AnkleR',
    ]),
  )
  expect(manifest('kite').nodes.map((n) => n.name)).toEqual(
    expect.arrayContaining(['Kite', 'Fan0', 'Fan1', 'Fan2', 'Fan3']),
  )
})
