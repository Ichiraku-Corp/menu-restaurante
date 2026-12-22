// Solo lo que usa el juego: así la librería 3D queda lo más liviana posible.
export {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  PlaneGeometry, BoxGeometry, CylinderGeometry, CircleGeometry, Shape, ShapeGeometry, ExtrudeGeometry,
  MeshStandardMaterial, MeshLambertMaterial, MeshBasicMaterial, ShadowMaterial,
  DirectionalLight, HemisphereLight, AmbientLight, Texture, CanvasTexture, TextureLoader,
  Vector2, Vector3, Quaternion, Matrix4, Euler, Color, Raycaster, MathUtils,
  SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, NearestFilter, ClampToEdgeWrapping, RepeatWrapping,
  PCFSoftShadowMap, PCFShadowMap, BasicShadowMap, DoubleSide, FrontSide, BackSide, NoToneMapping, ACESFilmicToneMapping
} from 'three';
