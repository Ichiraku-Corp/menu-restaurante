// Solo lo que usa el juego: así la librería 3D queda lo más liviana posible.
// Para rehacerla:  npm i three esbuild  &&  npx esbuild entrada-three.js --bundle --format=esm --minify --target=es2020 --outfile=../web/lib/three.ichiraku.min.js
export {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  PlaneGeometry, BoxGeometry, CylinderGeometry, CircleGeometry, SphereGeometry, TorusGeometry, LatheGeometry,
  MeshStandardMaterial, MeshLambertMaterial, MeshBasicMaterial,
  DirectionalLight, HemisphereLight, CanvasTexture,
  Vector2, Vector3, Quaternion, Color, MathUtils,
  SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping,
  PCFShadowMap, DoubleSide, NoToneMapping
} from 'three';
