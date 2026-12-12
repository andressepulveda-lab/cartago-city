import { Box3, Group, Vector3, type Object3D } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"

function fit(scene: Object3D, target: number, mode: "length" | "height", yaw: number) {
  const g = new Group()
  g.add(scene)
  g.rotation.y = yaw
  g.updateMatrixWorld(true)
  let box = new Box3().setFromObject(g)
  let size = box.getSize(new Vector3())
  const basis = mode === "height" ? size.y : Math.max(size.x, size.z, 0.001)
  g.scale.setScalar(target / basis)
  g.updateMatrixWorld(true)
  box = new Box3().setFromObject(g)
  const center = box.getCenter(new Vector3())
  g.position.x -= center.x
  g.position.z -= center.z
  g.position.y -= box.min.y
  g.traverse((obj) => {
    const mesh = obj as { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean }
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  })
  return g
}

export interface Kit {
  car: Group
  taxi: Group
  bus: Group
  police: Group
  lamp: Group
}

export async function loadKit(): Promise<Kit | null> {
  const loader = new GLTFLoader()
  const base = import.meta.env.BASE_URL
  try {
    const [car, taxi, bus, police, lamp] = await Promise.all([
      loader.loadAsync(`${base}models/sedan.glb`),
      loader.loadAsync(`${base}models/taxi.glb`),
      loader.loadAsync(`${base}models/truck.glb`),
      loader.loadAsync(`${base}models/police.glb`),
      loader.loadAsync(`${base}models/street_lamp/street_lamp.gltf`),
    ])
    return {
      car: fit(car.scene, 4.45, "length", Math.PI / 2),
      taxi: fit(taxi.scene, 4.5, "length", Math.PI / 2),
      bus: fit(bus.scene, 7.4, "length", Math.PI / 2),
      police: fit(police.scene, 4.6, "length", Math.PI / 2),
      lamp: fit(lamp.scene, 6.4, "height", 0),
    }
  } catch (err) {
    console.warn("No se pudieron cargar los modelos", err)
    return null
  }
}

export function cloneModel(template: Group) {
  return template.clone(true)
}
