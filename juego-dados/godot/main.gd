extends Node3D
# Línea base: una escena 3D mínima para medir el peso y el arranque del motor.
var cubo: MeshInstance3D

func _ready() -> void:
	var cam := Camera3D.new()
	cam.position = Vector3(0, 2, 5)
	add_child(cam)
	cam.look_at(Vector3.ZERO)
	var luz := DirectionalLight3D.new()
	luz.rotation_degrees = Vector3(-50, 30, 0)
	add_child(luz)
	cubo = MeshInstance3D.new()
	cubo.mesh = BoxMesh.new()
	add_child(cubo)
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__listo = performance.now()")

func _process(delta: float) -> void:
	cubo.rotate_y(delta)
