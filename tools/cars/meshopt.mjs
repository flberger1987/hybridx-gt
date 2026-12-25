// meshoptimizer (npm, MIT) thins out and packs the meshes. It is only needed to build the car files, so it is no dependency
// of the app: MESHOPT=<folder of the package> points to a copy outside of node_modules.
import { pathToFileURL } from 'node:url';
const dir = process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/').href : 'meshoptimizer/';
export const { MeshoptSimplifier } = await import(dir + 'meshopt_simplifier.js'), { MeshoptEncoder } = await import(dir + 'meshopt_encoder.js'); await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
