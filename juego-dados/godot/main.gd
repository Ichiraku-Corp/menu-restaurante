extends Node3D
# Mesa de dados 3D · la misma prueba técnica que web/, hecha en Godot 4.6 (export web de un solo hilo).
# Sirve para comparar peso, arranque y fluidez entre las dos formas de hacer el juego.
# Todo se arma por código: no hay que abrir el editor para cambiar nada.

signal tiros_listos

const ARRIBA := Vector3.UP
const CUARTO := PI / 2.0
const LADO := 0.22
const VIDA_MIA := 20
const VIDA_IMO := 18
const POR_RONDA := [[2, 2], [3, 2], [1, 3]]
const BORDE := -0.9                 # borde lejano de la mesa (donde se sienta la rival)
const TAPETE_X := 1.05
const TAPETE_Z0 := -0.80
const TAPETE_Z1 := -0.03
const FILA_MIA := -0.21
const FILA_RIVAL := -0.58
const IMO_PROF := 3.1               # qué tan lejos de la cámara va la lámina de Imo
const IMO_CUADROS := 40
const IMO_OJOS := 18                # cuadro del sticker con los ojos cerrados
const IMO_ALTO_PX := 382.0
# Dado de 6 caras. n = hacia dónde mira la cara; u = hacia dónde apunta la parte de arriba del número.
const CARAS := [
	{"v": 1, "n": Vector3(0, 1, 0), "u": Vector3(0, 0, -1)},
	{"v": 6, "n": Vector3(0, -1, 0), "u": Vector3(0, 0, 1)},
	{"v": 2, "n": Vector3(0, 0, 1), "u": Vector3(0, 1, 0)},
	{"v": 5, "n": Vector3(0, 0, -1), "u": Vector3(0, 1, 0)},
	{"v": 3, "n": Vector3(1, 0, 0), "u": Vector3(0, 1, 0)},
	{"v": 4, "n": Vector3(-1, 0, 0), "u": Vector3(0, 1, 0)},
]
# Tres niveles de calidad. Baja sola de nivel si el teléfono no llega a moverlo con soltura.
const CALIDADES := [
	{"nombre": "calidad alta", "dpr": 2.0, "sombras": 1024},
	{"nombre": "calidad media", "dpr": 1.5, "sombras": 512},
	{"nombre": "modo liviano", "dpr": 1.0, "sombras": 0},
]
const FRASES := {
	"inicio": ["Cargando partida… GG en 3, 2, 1.", "Nuevo retador detectado. Dificultad: fácil."],
	"espera": ["Tu turno. Sin presión…", "Dale, lanza. Yo cuento los cuadros."],
	"piensa": ["Calculando probabilidades…", "Lag mental… un segundo."],
	"tira": ["¡Combo!", "Ejecutando jugada."],
	"gana_choque": ["¡Eso es habilidad, no suerte!", "Resistencia a los dados +1."],
	"pierde_choque": ["Lag. Eso no cuenta… ¿o sí?", "Ok, eso fue un buen golpe."],
	"empate_choque": ["Empate. Reintentando…"],
	"vida_baja": ["Barra de vida en rojo. Modo serio activado.", "¡Necesito una poción!"],
	"gana": ["GG. Tus dados ahora son de mi colección."],
	"pierde": ["Logro desbloqueado: vencer a Imo. GG, bien jugado."],
}
# Cada momento tiene su cara: gesto, etiqueta, milisegundos con los ojos cerrados y si suda.
const CARAS_IMO := {
	"inicio": ["saluda", "Start", 0, false],
	"espera": ["asiente", "", 0, false],
	"piensa": ["ladea", "Cargando…", 900, false],
	"tira": ["empuja", "¡Combo!", 0, false],
	"gana_choque": ["salta", "GG", 0, false],
	"pierde_choque": ["tiembla", "Lag", 700, true],
	"empate_choque": ["ladea", "Igual", 0, false],
	"vida_baja": ["tiembla", "¡Poción!", 500, true],
	"gana": ["salta", "GG", 0, false],
	"pierde": ["tiembla", "GG…", 1200, true],
}

var c_noche := Color.html("#1B2D6B")
var c_noche2 := Color.html("#101b47")
var c_tinta := Color.html("#18244f")
var c_rosa := Color.html("#EA5BA6")
var c_celeste := Color.html("#2FB2E8")
var c_oro := Color.html("#FFC928")
var c_miso := Color.html("#F38C32")
var c_imo := Color.html("#F5BE14")
var c_crema := Color.html("#FAF6F0")

var f600: Font
var f800: Font
var f900: Font
var fjp: Font

var cam: Camera3D
var cam_base: Transform3D
var sol: DirectionalLight3D
var fondo: MeshInstance3D
var imo: Sprite3D
var imo_base := Vector3.ZERO
var imo_alto := 1.0
var imo_t := 0.0
var imo_ojos_hasta := 0
var tween_imo: Tween
var apoyos := PackedVector3Array()
var dados := {"yo": [], "rival": []}
var tiros: Array = []
var pendientes := 0

var ui: Control
var u := 4.0                        # 1 % del alto del juego, en píxeles
var tam := Vector2(1280, 720)       # tamaño del juego, siempre horizontal
var girado := false
var nivel := 0
var automatica := true
var medidos := 0
var lentos := 0
var t_inicio := 0
var t_fps := 0.0

# estado del choque de prueba
var ronda := 0
var vida_yo := VIDA_MIA
var vida_rival := VIDA_IMO
var decision := {"mios": [], "rival": []}
var fase := "espera"
var ultima_frase := ""
# lo que muestra la pantalla (se vuelve a pintar entero cuando cambia el tamaño)
var v := {
	"decidido": "", "ok": false, "boton": "Lanzar", "boton_activo": false, "globo": "", "emote": "",
	"cartel": "", "cartel_clase": "", "total_yo": "", "total_rival": "", "fin": "", "fin_texto": "", "gira": false,
}
var marca_yo := Vector3.ZERO
var marca_rival := Vector3.ZERO
var n := {}                          # nodos de la interfaz, por nombre
var t_globo := 0
var t_emote := 0


func _ready() -> void:
	f600 = load("res://fuentes/poppins-600.woff2")
	f800 = load("res://fuentes/poppins-800.woff2")
	f900 = load("res://fuentes/poppins-900.woff2")
	fjp = load("res://fuentes/noto-sans-jp-900.woff2")
	_armar_mundo()
	_calidad_inicial()
	get_viewport().size_changed.connect(_al_cambiar_tam)
	_al_cambiar_tam()
	if girado:
		v.gira = true
		_pintar()
		get_tree().create_timer(2.8).timeout.connect(func(): v.gira = false; _pintar())
	_nueva_ronda()
	await get_tree().process_frame
	await get_tree().process_frame
	t_inicio = Time.get_ticks_msec()
	_js("window.__listo = performance.now()")
	if "--auto" in OS.get_cmdline_user_args():
		_prueba_automatica()


# Prueba sin pantalla: juega varios choques seguidos y revisa que cada dado caiga en lo decidido.
#   godot --headless --path . -- --auto
func _prueba_automatica() -> void:
	var fallos := 0
	for i in 6:
		if fase == "fin":
			_otra_vez()
		elif fase == "siguiente":
			_nueva_ronda()
		var antes := JSON.stringify(decision)
		await _jugar()
		print("choque ", ronda, " ", antes, " -> ", v.decidido, " | ", v.cartel, " | vidas ", vida_yo, "/", vida_rival, " | fase ", fase)
		if not v.ok:
			fallos += 1
	print("PRUEBA AUTOMATICA: ", "todo cayó igual" if fallos == 0 else "%d fallos" % fallos)
	get_tree().quit(fallos)


func _js(codigo: String) -> Variant:
	if OS.has_feature("web"):
		return JavaScriptBridge.eval(codigo)
	return null


# ---------------------------------------------------------------- el mundo 3D

func _material(color: Color, textura: Texture2D = null) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.albedo_texture = textura
	m.roughness = 1.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED       # mate, como la versión web: más barato de dibujar
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m


func _caja3d(tamano: Vector3, pos: Vector3, color: Color) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = tamano
	mi.mesh = b
	mi.material_override = _material(color)
	mi.position = pos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


func _lamina(padre: Node3D, textura: Texture2D, transparente: bool) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = QuadMesh.new()
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_texture = textura
	if transparente:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	padre.add_child(mi)
	return mi


func _armar_mundo() -> void:
	var amb := Environment.new()
	amb.background_mode = Environment.BG_COLOR
	amb.background_color = c_noche
	amb.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	amb.ambient_light_color = Color(0.86, 0.88, 0.97)
	amb.ambient_light_energy = 0.40
	amb.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	var we := WorldEnvironment.new()
	we.environment = amb
	add_child(we)

	# La cámara mira la mesa desde arriba (45°) para que el número de arriba de cada dado se lea bien.
	cam = Camera3D.new()
	var ojo := Vector3(0, 2.0, 1.171)
	cam_base = Transform3D(Basis.looking_at(Vector3(0, 0, -0.829) - ojo, ARRIBA), ojo)
	cam.transform = cam_base
	cam.fov = 38.0
	cam.near = 0.1
	cam.far = 30.0
	add_child(cam)
	cam.make_current()

	# Luz casi desde arriba y un poco desde atrás: la cara de arriba del dado queda clara y los lados, apagados.
	sol = DirectionalLight3D.new()
	var foco := Vector3(-0.55, 4.0, -1.0)
	sol.transform = Transform3D(Basis.looking_at(Vector3(0, 0, -0.3) - foco, ARRIBA), foco)
	sol.light_color = Color(1.0, 0.96, 0.88)
	sol.light_energy = 0.66
	sol.shadow_enabled = true
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sol.directional_shadow_max_distance = 7.0
	sol.shadow_bias = 0.04
	sol.shadow_normal_bias = 1.0
	sol.shadow_blur = 1.4
	add_child(sol)

	# La barra color crema, el filo rosa del borde lejano y el tapete azul donde caen los dados.
	_caja3d(Vector3(7, 0.12, 2.2), Vector3(0, -0.06, BORDE + 1.1), c_crema)
	_caja3d(Vector3(7, 0.035, 0.07), Vector3(0, 0.0175, BORDE + 0.035), c_rosa)
	var tapete := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(TAPETE_X * 2.0, TAPETE_Z1 - TAPETE_Z0)
	tapete.mesh = pm
	var mt := _material(Color.WHITE, load("res://arte/tapete.png"))
	mt.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	tapete.material_override = mt
	tapete.position = Vector3(0, 0.002, (TAPETE_Z0 + TAPETE_Z1) / 2.0)
	tapete.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(tapete)

	# El fondo (degradado azul, resplandor amarillo y puntitos) es una sola imagen pegada a la cámara.
	fondo = _lamina(cam, load("res://arte/fondo.webp"), false)

	# Imo: una lámina con todos los cuadros de su sticker animado, pegada a la cámara y detrás de la mesa.
	imo = Sprite3D.new()
	imo.texture = load("res://arte/imo-atlas.webp")
	imo.hframes = 8
	imo.vframes = 5
	imo.shaded = false
	imo.alpha_cut = SpriteBase3D.ALPHA_CUT_DISABLED
	imo.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	imo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cam.add_child(imo)

	# Los dados: 3 míos (blancos) y 3 de Imo (amarillos).
	var malla := _malla_dado()
	for lado in ["yo", "rival"]:
		var md := _material(Color.WHITE, load("res://arte/dado-blanco.png" if lado == "yo" else "res://arte/dado-imo.png"))
		md.roughness = 0.36
		md.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
		for i in 3:
			var mi := MeshInstance3D.new()
			mi.mesh = malla
			mi.material_override = md
			mi.visible = false
			add_child(mi)
			dados[lado].append(mi)

	var capa := CanvasLayer.new()
	add_child(capa)
	ui = Control.new()
	ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	capa.add_child(ui)


# Cubo con los bordes y las esquinas "limados" para que parezca un dado de verdad.
func _malla_dado(bisel := 0.13) -> ArrayMesh:
	var h := LADO / 2.0
	var s := h - LADO * bisel
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var uvs := PackedVector2Array()
	var idx := PackedInt32Array()
	var liso := Vector2(0.625, 0.75)            # casilla con el color liso del cuerpo
	apoyos.clear()
	var tri := func(i: int, j: int, k: int, fuera: Vector3) -> void:
		var nn := (pos[j] - pos[i]).cross(pos[k] - pos[i])
		if nn.dot(fuera) > 0.0:                    # Godot quiere las caras al revés que la web
			idx.append_array([i, k, j])
		else:
			idx.append_array([i, j, k])
	for i in CARAS.size():                       # las 6 caras con su número
		var c: Dictionary = CARAS[i]
		var nc: Vector3 = c.n
		var uc: Vector3 = c.u
		var r := uc.cross(nc)
		var m := 0.012
		var u0 := (i % 4) / 4.0 + m
		var u1 := (i % 4 + 1) / 4.0 - m
		var va := (i / 4) / 2.0 + m                  # arriba de la casilla
		var vb := (i / 4 + 1) / 2.0 - m              # abajo de la casilla
		var base := pos.size()
		for e in [[-1, -1, u0, vb], [1, -1, u1, vb], [1, 1, u1, va], [-1, 1, u0, va]]:
			var p: Vector3 = nc * h + r * (e[0] * s) + uc * (e[1] * s)
			apoyos.append(p)
			pos.append(p)
			nor.append(nc)
			uvs.append(Vector2(e[2], e[3]))
		tri.call(base, base + 1, base + 2, nc)
		tri.call(base, base + 2, base + 3, nc)
	for i in 6:                                  # los 12 bordes
		for j in range(i + 1, 6):
			var a: Vector3 = CARAS[i].n
			var b: Vector3 = CARAS[j].n
			if absf(a.dot(b)) > 0.001:
				continue
			var e := a.cross(b)
			var ca := a * h + b * s
			var cb := b * h + a * s
			var base := pos.size()
			pos.append_array([ca - e * s, ca + e * s, cb + e * s, cb - e * s])
			nor.append_array([a, a, b, b])
			uvs.append_array([liso, liso, liso, liso])
			tri.call(base, base + 1, base + 2, a + b)
			tri.call(base, base + 2, base + 3, a + b)
	for sx in [-1, 1]:                           # las 8 esquinas
		for sy in [-1, 1]:
			for sz in [-1, 1]:
				var base := pos.size()
				pos.append_array([Vector3(sx * h, sy * s, sz * s), Vector3(sx * s, sy * h, sz * s), Vector3(sx * s, sy * s, sz * h)])
				nor.append_array([Vector3(sx, 0, 0), Vector3(0, sy, 0), Vector3(0, 0, sz)])
				uvs.append_array([liso, liso, liso])
				tri.call(base, base + 1, base + 2, Vector3(sx, sy, sz))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = pos
	arr[Mesh.ARRAY_NORMAL] = nor
	arr[Mesh.ARRAY_TEX_UV] = uvs
	arr[Mesh.ARRAY_INDEX] = idx
	var malla := ArrayMesh.new()
	malla.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return malla


# ---------------------------------------------------------------- el tiro
# El resultado NO lo decide la animación. Llega decidido de antemano (en el juego real, por el servidor)
# y el tiro se calcula "hacia atrás": se parte de cómo debe quedar el dado y se arma un recorrido
# (vuelo, dos rebotes y unas vueltas rodando) que termina exactamente ahí.

func _orientacion_final(valor: int, desvio: float) -> Quaternion:
	var nc := Vector3.UP
	var uc := Vector3.FORWARD
	for c in CARAS:
		if c.v == valor:
			nc = c.n
			uc = c.u
	var qa := Quaternion.IDENTITY
	if nc.dot(ARRIBA) < -0.999:
		qa = Quaternion(Vector3.RIGHT, PI)
	elif nc.dot(ARRIBA) < 0.999:
		qa = Quaternion(nc, ARRIBA)
	var arriba_num := qa * uc
	var giro := PI + desvio - atan2(arriba_num.x, arriba_num.z)   # el número queda derecho para quien juega
	return Quaternion(ARRIBA, giro) * qa


func _apoyo(q: Quaternion) -> float:
	var minimo := INF
	for p in apoyos:
		minimo = minf(minimo, (q * p).y)
	return -minimo


func _cara_arriba(q: Quaternion) -> int:
	var mejor := 0
	var maximo := -2.0
	for c in CARAS:
		var y: float = (q * (c.n as Vector3)).y
		if y > maximo:
			maximo = y
			mejor = c.v
	return mejor


func _planear(desde: Vector2, hasta: Vector2, valor: int, alto0: float, arco := 0.12) -> Dictionary:
	var dir := Vector3(hasta.x - desde.x, 0, hasta.y - desde.y)
	var largo := dir.length()
	dir = dir.normalized()
	var cuartos := 3 if largo > 0.95 else 2          # cuartos de vuelta rodando sobre la mesa
	var dq: Array = [0.11, 0.15, 0.22].slice(3 - cuartos)
	var kq: Array = [0.25, 0.45, 0.62].slice(3 - cuartos)
	var tg := 0.36 + 0.24 + 0.14
	var fin_rodar := tg
	for d in dq:
		fin_rodar += d
	var l_aire := maxf(0.05, largo - cuartos * LADO)
	return {
		"qf": _orientacion_final(valor, (randf() - 0.5) * 0.7), "desde": desde, "dir": dir, "largo": largo,
		"eje_rodar": ARRIBA.cross(dir).normalized(), "cuartos": cuartos, "dq": dq, "kq": kq, "tg": tg,
		"l_aire": l_aire, "alto0": alto0, "arco": arco, "h_b": 0.13 + randf() * 0.05,
		"giro_aire": (-1.0 if randf() < 0.5 else 1.0) * (1.2 + randf()) * PI,
		"eje2": dir.rotated(ARRIBA, (randf() - 0.5) * 0.9), "fin_rodar": fin_rodar, "dur": fin_rodar + 0.3,
	}


func _estado(p: Dictionary, t: float) -> Transform3D:
	var t_a := 0.36
	var t_b := 0.24
	var t_c := 0.14
	var w_a := 19.0
	var w_b := 16.0
	var w_c := 13.0
	var tg: float = p.tg
	var cuartos: int = p.cuartos
	var l_aire: float = p.l_aire
	var d_a := l_aire * 0.58
	var d_b := l_aire * 0.28
	var d_c := l_aire * 0.14
	var dist := 0.0
	var alto := 0.0
	var rodar := 0.0
	var volteo := 0.0
	if t < tg:
		if t < t_a:
			var s := maxf(0.0, t) / t_a
			dist = d_a * s
			alto = p.alto0 * (1.0 - s * s) + 4.0 * p.arco * s * (1.0 - s)
			rodar = cuartos * CUARTO + w_c * t_c + w_b * t_b + w_a * (t_a - t)
		elif t < t_a + t_b:
			var s := (t - t_a) / t_b
			dist = d_a + d_b * s
			alto = 4.0 * p.h_b * s * (1.0 - s)
			rodar = cuartos * CUARTO + w_c * t_c + w_b * (t_a + t_b - t)
		else:
			var s := (t - t_a - t_b) / t_c
			dist = d_a + d_b + d_c * s
			alto = 4.0 * 0.04 * s * (1.0 - s)
			rodar = cuartos * CUARTO + w_c * (tg - t)
		volteo = p.giro_aire * pow((tg - maxf(0.0, t)) / tg, 1.5)
	elif t < p.fin_rodar:
		var k := 0
		var t0 := tg
		while k < cuartos - 1 and t >= t0 + p.dq[k]:
			t0 += p.dq[k]
			k += 1
		var s: float = (t - t0) / p.dq[k]
		var alfa: float = (s + p.kq[k] * sin(TAU * s) / TAU) * CUARTO
		rodar = (cuartos - k) * CUARTO - alfa
		dist = l_aire + k * LADO + (LADO / 2.0) * (1.0 - cos(alfa) + sin(alfa))   # rueda sobre su borde, sin patinar
	else:
		var x: float = minf(t, p.dur) - p.fin_rodar                                 # el temblorcito final
		rodar = -0.06 * sin(TAU * x / 0.17) * exp(-x / 0.07)
		dist = p.largo
	var q := Quaternion(p.eje_rodar, -rodar)
	if volteo != 0.0:
		q = q * Quaternion(p.eje2, -volteo)
	q = q * (p.qf as Quaternion)
	var dir: Vector3 = p.dir
	var desde: Vector2 = p.desde
	return Transform3D(Basis(q), Vector3(desde.x + dir.x * dist, alto + _apoyo(q), desde.y + dir.z * dist))


func _lanzar(lado: String, valores: Array) -> void:
	var mios := lado == "yo"
	var cuantos := valores.size()
	var paso := 0.37
	var fila := FILA_MIA if mios else FILA_RIVAL
	var x0 := (-0.12 if mios else 0.12) - (cuantos - 1) * paso / 2.0
	var ahora := Time.get_ticks_msec() / 1000.0
	for i in cuantos:
		var k := i if mios else cuantos - 1 - i
		var hasta := Vector2(x0 + k * paso + (randf() - 0.5) * 0.07, fila + (randf() - 0.5) * 0.09)
		var desde := Vector2(0.8 + i * 0.13, 0.44 + i * 0.04) if mios else Vector2(-0.75 - i * 0.13, -1.02)
		tiros.append({"malla": dados[lado][i], "plan": _planear(desde, hasta, valores[i], 0.3 if mios else 0.32), "t0": ahora + i * 0.07, "encoge": false})
		pendientes += 1
	await tiros_listos


func _recoger_dados() -> void:
	for lado in dados:
		for m in dados[lado]:
			if m.visible:
				tiros.append({"malla": m, "encoge": true, "t0": Time.get_ticks_msec() / 1000.0})


func _process(delta: float) -> void:
	var ahora := Time.get_ticks_msec() / 1000.0
	for i in range(tiros.size() - 1, -1, -1):
		var o: Dictionary = tiros[i]
		var t: float = ahora - o.t0
		if t < 0.0:
			continue
		var m: MeshInstance3D = o.malla
		if o.encoge:
			var e := maxf(0.0, 1.0 - t / 0.22)
			m.scale = Vector3.ONE * maxf(e, 0.001)
			if e == 0.0:
				m.visible = false
				tiros.remove_at(i)
			continue
		m.visible = true
		var tr := _estado(o.plan, minf(t, o.plan.dur))
		m.transform = tr.scaled_local(Vector3.ONE * minf(1.0, 0.4 + t / 0.12))
		if t >= o.plan.dur:
			tiros.remove_at(i)
			pendientes -= 1
			if pendientes == 0:
				tiros_listos.emit()

	# la animación de Imo: 10 cuadros por segundo, o el cuadro de ojos cerrados mientras dure el gesto
	imo_t += delta
	imo.frame = IMO_OJOS if Time.get_ticks_msec() < imo_ojos_hasta else int(imo_t * 10.0) % IMO_CUADROS

	# ¿va justo? entonces baja un nivel de calidad
	if automatica and t_inicio > 0 and Time.get_ticks_msec() - t_inicio > 1200 and delta < 0.25:
		medidos += 1
		if delta > 0.024:
			lentos += 1
		if medidos >= 90:
			if lentos > 45 and nivel < CALIDADES.size() - 1:
				nivel += 1
				_poner_calidad()
			medidos = 0
			lentos = 0
	t_fps += delta
	if t_fps >= 0.5:
		t_fps = 0.0
		var cps := int(round(Engine.get_frames_per_second()))
		if n.has("fps"):
			(n.fps as Button).text = "%d cuadros/s · %s%s" % [cps, CALIDADES[nivel].nombre, "" if automatica else " (fijo)"]
		_js("window.__cps = %d" % cps)
	var ms := Time.get_ticks_msec()
	if t_globo > 0 and ms > t_globo:
		t_globo = 0
		v.globo = ""
		_pintar()
	if t_emote > 0 and ms > t_emote:
		t_emote = 0
		v.emote = ""
		_pintar()


# ---------------------------------------------------------------- calidad

func _calidad_inicial() -> void:
	var pedida: Variant = _js("new URLSearchParams(location.search).get('calidad')")
	if pedida != null and str(pedida) != "":
		nivel = clampi(int(str(pedida)), 0, CALIDADES.size() - 1)
		automatica = false
	_poner_calidad()


func _poner_calidad() -> void:
	var c: Dictionary = CALIDADES[nivel]
	var dpr := maxf(1.0, DisplayServer.screen_get_scale())
	var vp := get_viewport()
	vp.scaling_3d_scale = minf(1.0, c.dpr / dpr)
	vp.msaa_3d = Viewport.MSAA_DISABLED if c.sombras == 0 else Viewport.MSAA_2X
	sol.shadow_enabled = c.sombras > 0
	if c.sombras > 0:
		RenderingServer.directional_shadow_atlas_set_size(c.sombras, true)


func _cambiar_calidad() -> void:
	nivel = (nivel + 1) % CALIDADES.size()
	automatica = false
	_poner_calidad()


# ---------------------------------------------------------------- pantalla: solo horizontal

func _a_juego(p: Vector2) -> Vector2:
	# De un punto de la ventana a un punto del juego (ya "desgirado").
	return Vector2(p.y, get_viewport().size.x - p.x) if girado else p


func _en_pantalla(p: Vector3) -> Vector2:
	return _a_juego(cam.unproject_position(p))


func _al_cambiar_tam() -> void:
	var vp := Vector2(get_viewport().size)
	# Teléfono en vertical (o con el giro bloqueado): el juego se dibuja girado y basta con voltear el teléfono.
	girado = vp.x < vp.y and DisplayServer.is_touchscreen_available()
	tam = Vector2(vp.y, vp.x) if girado else vp
	u = tam.y / 100.0
	var asp := tam.x / tam.y
	var mitad169 := atan(tan(deg_to_rad(19.0)) * 16.0 / 9.0)
	var fov := 38.0 if asp >= 16.0 / 9.0 else rad_to_deg(2.0 * atan(tan(mitad169) / asp))
	cam.fov = fov
	cam.keep_aspect = Camera3D.KEEP_WIDTH if girado else Camera3D.KEEP_HEIGHT
	cam.transform = cam_base * Transform3D(Basis(Vector3.BACK, PI / 2.0), Vector3.ZERO) if girado else cam_base
	ui.rotation = PI / 2.0 if girado else 0.0
	ui.position = Vector2(vp.x, 0) if girado else Vector2.ZERO
	ui.size = tam

	var mitad := tan(deg_to_rad(fov) / 2.0)
	# el fondo cubre toda la vista sin deformarse (la imagen mide 2,17 de ancho por 1 de alto)
	var alto_fondo := 2.0 * 12.0 * mitad * 1.02
	fondo.position = Vector3(0, 0, -12.0)
	fondo.scale = Vector3(alto_fondo * maxf(asp, 2.17), alto_fondo * maxf(1.0, asp / 2.17), 1)

	# Imo ocupa el 76 % del alto y el borde lejano de la mesa la corta a la altura del pecho.
	var visible_h := 2.0 * IMO_PROF * mitad
	var y_borde := _en_pantalla(Vector3(0, 0.035, BORDE)).y / tam.y
	imo_alto = 0.76 * visible_h
	imo.pixel_size = imo_alto / IMO_ALTO_PX
	imo_base = Vector3(-0.0664 * imo_alto, (0.5 - (y_borde - 0.62 * 0.76 + 0.38)) * visible_h, -IMO_PROF)
	if tween_imo == null or not tween_imo.is_running():
		imo.position = imo_base
	_armar_ui()
	_pintar()


# ---------------------------------------------------------------- la interfaz

func _estilo(color: Color, radio: float, borde := 0.0, color_borde := Color.BLACK) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = color
	sb.set_corner_radius_all(int(round(radio)))
	sb.set_border_width_all(int(round(borde)))
	sb.border_color = color_borde
	sb.anti_aliasing = true
	return sb


func _panel(padre: Control, pos: Vector2, tamano: Vector2, estilo: StyleBox) -> Panel:
	var p := Panel.new()
	p.add_theme_stylebox_override("panel", estilo)
	p.position = pos
	p.size = tamano
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	padre.add_child(p)
	return p


func _texto(padre: Control, t: String, fuente: Font, tamano: float, color: Color, pos := Vector2.ZERO) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_override("font", fuente)
	l.add_theme_font_size_override("font_size", int(round(tamano)))
	l.add_theme_color_override("font_color", color)
	l.position = pos
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	padre.add_child(l)
	return l


func _ancho(t: String, fuente: Font, tamano: float) -> float:
	return fuente.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, int(round(tamano))).x


# Una pastilla con texto centrado. ancla: 0 = pos es la esquina de arriba a la izquierda, 1 = el centro, 2 = arriba a la derecha.
func _pastilla(padre: Control, t: String, fuente: Font, tamano: float, color: Color, estilo: StyleBox, pos: Vector2, relleno: Vector2, ancla := 0, ancho_min := 0.0) -> Panel:
	var w := maxf(ancho_min, _ancho(t, fuente, tamano) + relleno.x * 2.0)
	var h := tamano * 1.5 + relleno.y * 2.0
	var esquina := pos
	if ancla == 1:
		esquina = pos - Vector2(w, h) / 2.0
	elif ancla == 2:
		esquina = pos - Vector2(w, 0)
	var p := _panel(padre, esquina, Vector2(w, h), estilo)
	p.pivot_offset = Vector2(w, h) / 2.0
	var l := _texto(p, t, fuente, tamano, color)
	l.size = Vector2(w, h)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	return p


func _boton(padre: Control, t: String, pos: Vector2, tamano: Vector2, fuente: Font, tam_fuente: float, estilo: StyleBox, color: Color, accion: Callable) -> Button:
	var b := Button.new()
	b.text = t
	b.position = pos
	b.size = tamano
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", fuente)
	b.add_theme_font_size_override("font_size", int(round(tam_fuente)))
	for nombre in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_disabled_color"]:
		b.add_theme_color_override(nombre, color)
	for nombre in ["normal", "hover", "pressed", "disabled", "focus"]:
		b.add_theme_stylebox_override(nombre, estilo)
	b.pressed.connect(accion)
	padre.add_child(b)
	return b


func _placa(pos: Vector2, quien: String, con_nivel: bool, color_a: Color, color_b: Color) -> Dictionary:
	var p := _panel(ui, pos, Vector2(40, 15.4) * u, _estilo(Color(c_noche2, 0.88), 3.6 * u, 0.5 * u, Color(1, 1, 1, 0.18)))
	var nombre := _texto(p, quien, f900, 4.8 * u, c_crema, Vector2(2.8, 0.9) * u)
	if con_nivel:
		_texto(p, "イモ", fjp, 3.3 * u, c_imo, Vector2(2.8 * u + _ancho(quien, f900, 4.8 * u) + 1.6 * u, 2.5 * u))
		_pastilla(p, "Nivel 1", f800, 3.1 * u, c_tinta, _estilo(c_imo, 9 * u), Vector2(37.2, 2.6) * u, Vector2(1.9, -0.3) * u, 2)
	nombre.size.y = 7 * u
	var ancho_barra := 22.5 * u
	_panel(p, Vector2(2.8, 10.2) * u, Vector2(ancho_barra, 2.7 * u), _estilo(Color(1, 1, 1, 0.22), 2 * u))
	var sb := _estilo(color_a, 2 * u)
	var relleno := _panel(p, Vector2(2.8, 10.2) * u, Vector2(ancho_barra, 2.7 * u), sb)
	var num := _texto(p, "", f800, 3.3 * u, c_crema, Vector2(27.2, 8.8) * u)
	return {"relleno": relleno, "num": num, "ancho": ancho_barra}


func _armar_ui() -> void:
	for c in ui.get_children():
		c.queue_free()
	n = {}
	var ancho := tam.x
	var alto := tam.y
	n.rival = _placa(Vector2(3, 3) * u, "IMO", true, c_rosa, c_miso)
	n.yo = _placa(Vector2(3 * u, alto - 18.4 * u), "TÚ", false, c_celeste, c_celeste)
	n.fps = _boton(ui, "midiendo…", Vector2(ancho - 59 * u, 3 * u), Vector2(56, 9) * u, f600, 2.9 * u, _estilo(Color(c_noche2, 0.82), 9 * u, maxf(1.0, 0.25 * u), Color(1, 1, 1, 0.3)), Color.html("#dbe3ff"), _cambiar_calidad)
	var sb := _estilo(c_rosa, 4.2 * u, 0.7 * u, c_tinta)
	sb.shadow_color = c_tinta
	sb.shadow_size = 1
	sb.shadow_offset = Vector2(0, 1.2 * u)
	n.boton = _boton(ui, "Lanzar", Vector2(ancho - 43 * u, alto - 17.6 * u), Vector2(40, 14) * u, f900, 5 * u, sb, Color.WHITE, _al_tocar_boton)
	n.capa_dinamica = Control.new()
	(n.capa_dinamica as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(n.capa_dinamica)


func _pintar_vidas() -> void:
	if not n.has("rival"):
		return
	for par in [[n.rival, vida_rival, VIDA_IMO], [n.yo, vida_yo, VIDA_MIA]]:
		var d: Dictionary = par[0]
		(d.relleno as Panel).size.x = d.ancho * clampf(float(par[1]) / par[2], 0.0, 1.0)
		(d.relleno as Panel).visible = par[1] > 0
		(d.num as Label).text = "%d / %d" % [maxi(0, par[1]), par[2]]


# Vuelve a dibujar lo que cambia durante el choque: notas, globo, etiqueta, totales, cartel y ventanas.
func _pintar() -> void:
	if not n.has("capa_dinamica"):
		return
	var capa: Control = n.capa_dinamica
	for c in capa.get_children():
		c.queue_free()
	var ancho := tam.x
	var alto := tam.y
	_pintar_vidas()
	(n.boton as Button).text = v.boton
	var ancho_boton := maxf(40 * u, _ancho(v.boton, f900, 5 * u) + 6.8 * u)
	(n.boton as Button).size.x = ancho_boton
	(n.boton as Button).position.x = tam.x - 3 * u - ancho_boton
	(n.boton as Button).disabled = not v.boton_activo
	(n.boton as Button).modulate = Color(1, 1, 1, 1.0 if v.boton_activo else 0.5)

	_pastilla(capa, "Choque %d" % ronda, f800, 3.1 * u, Color.WHITE, _estilo(c_rosa, 2.4 * u), Vector2(3, 21.5) * u, Vector2(2.2, 0.2) * u)
	if v.decidido != "":
		_pastilla(capa, v.decidido, f600, 3.1 * u, Color.html("#0b5d37") if v.ok else c_tinta, _estilo(Color.html("#dff7e8") if v.ok else Color(c_crema, 0.95), 2.4 * u), Vector2(3, 28.2) * u, Vector2(2.2, 0.2) * u)

	# la caja donde está Imo en pantalla, para colgarle el globo, la etiqueta y la gota
	var y_borde := _en_pantalla(Vector3(0, 0.035, BORDE)).y
	var lado_imo := 0.76 * alto
	var esquina_imo := Vector2(ancho / 2.0 - lado_imo / 2.0, y_borde - 0.62 * lado_imo)
	if v.emote != "":
		var e := _pastilla(capa, v.emote, f900, 4.6 * u, Color.WHITE, _estilo(c_rosa, 2.4 * u, 0.6 * u, c_tinta), esquina_imo + Vector2(0.70, 0.04) * lado_imo, Vector2(2.0, 0.0) * u)
		e.rotation = deg_to_rad(8)
	if v.globo != "":
		var max_ancho := minf(58 * u, ancho / 2.0 - 31 * u) - 5.6 * u
		var tf := 4.0 * u
		var medida := f800.get_multiline_string_size(v.globo, HORIZONTAL_ALIGNMENT_LEFT, max_ancho, int(round(tf)))
		var w := minf(max_ancho, _ancho(v.globo, f800, tf)) + 5.6 * u + 2
		var pos := Vector2(ancho / 2.0 + 27 * u, 14 * u)
		_panel(capa, pos + Vector2(0.9, 0.9) * u, Vector2(w, medida.y + 3.6 * u), _estilo(c_rosa, 3.6 * u))
		var g := _panel(capa, pos, Vector2(w, medida.y + 3.6 * u), _estilo(Color.WHITE, 3.6 * u, 0.6 * u, c_tinta))
		var l := Label.new()
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size = Vector2(max_ancho + 2, 0)
		l.add_theme_font_override("font", f800)
		l.add_theme_font_size_override("font_size", int(round(tf)))
		l.add_theme_color_override("font_color", c_tinta)
		l.position = Vector2(2.8, 1.8) * u
		l.size = Vector2(max_ancho + 2, medida.y)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		l.text = v.globo
		g.add_child(l)
		# el piquito del globo, apuntando a Imo
		var pico := _panel(capa, pos + Vector2(-1.3, 3.4) * u, Vector2(2.6, 2.6) * u, _estilo(Color.WHITE, 0.3 * u, 0.6 * u, c_tinta))
		pico.rotation = deg_to_rad(45)
		pico.pivot_offset = Vector2(1.3, 1.3) * u
		capa.move_child(pico, g.get_index())
		_panel(capa, pos + Vector2(0.5, 2.6) * u, Vector2(2.2, 4.4) * u, _estilo(Color.WHITE, 0))
	for par in [[v.total_yo, marca_yo, Color.WHITE], [v.total_rival, marca_rival, c_imo]]:
		if par[0] != "":
			var sb := _estilo(par[2], 9 * u, 0.7 * u, c_tinta)
			_pastilla(capa, par[0], f900, 6.4 * u, c_tinta, sb, _en_pantalla(par[1]), Vector2(2.0, 0.7) * u, 1, 11 * u)
	if v.cartel != "":
		var fondo_cartel := c_rosa
		var tinta_cartel := Color.WHITE
		if v.cartel_clase == "pierdo":
			fondo_cartel = c_noche2
		elif v.cartel_clase == "empate":
			fondo_cartel = c_celeste
			tinta_cartel = c_tinta
		var c := _pastilla(capa, v.cartel, f900, 4.6 * u, tinta_cartel, _estilo(fondo_cartel, 2.8 * u, 0.7 * u, c_tinta), Vector2(ancho / 2.0, alto - 9.4 * u), Vector2(3.4, 0.6) * u, 1)
		c.rotation = deg_to_rad(-2)
	if v.fin != "":
		var velo := ColorRect.new()
		velo.color = Color(c_noche2, 0.74)
		velo.size = tam
		capa.add_child(velo)
		var caja := _panel(capa, Vector2(ancho / 2.0 - 45 * u, alto / 2.0 - 24 * u), Vector2(90, 48) * u, _estilo(Color.WHITE, 5 * u, 0.8 * u, c_tinta))
		var t1 := _texto(caja, v.fin, f900, 10 * u, c_rosa, Vector2(0, 3 * u))
		t1.size = Vector2(90 * u, 13 * u)
		t1.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var t2 := _texto(caja, v.fin_texto, f600, 4.2 * u, c_tinta, Vector2(0, 17.5 * u))
		t2.size = Vector2(90 * u, 7 * u)
		t2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_boton(caja, "Jugar otra vez", Vector2(22, 28) * u, Vector2(46, 14) * u, f900, 5 * u, _estilo(c_rosa, 4.2 * u, 0.7 * u, c_tinta), Color.WHITE, _otra_vez)
	if v.gira:
		var velo := ColorRect.new()
		velo.color = Color(c_noche2, 0.84)
		velo.size = tam
		velo.mouse_filter = Control.MOUSE_FILTER_IGNORE
		capa.add_child(velo)
		var t := _texto(capa, "Gira tu teléfono", f900, 8 * u, c_crema)
		t.size = tam
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		t.vertical_alignment = VERTICAL_ALIGNMENT_CENTER


func _flotar(texto: String, pos: Vector2) -> void:
	var l := _texto(ui, texto, f900, 13 * u, Color.WHITE)
	l.add_theme_color_override("font_outline_color", c_tinta)
	l.add_theme_constant_override("outline_size", int(round(2.2 * u)))
	l.position = pos - Vector2(_ancho(texto, f900, 13 * u) / 2.0, 0)
	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(l, "position:y", l.position.y - 9 * u, 1.2)
	tw.tween_property(l, "modulate:a", 0.0, 0.5).set_delay(0.7)
	tw.chain().tween_callback(l.queue_free)


# ---------------------------------------------------------------- Imo: caras, gestos y frases

func _gesto(nombre: String) -> void:
	if tween_imo != null:
		tween_imo.kill()
	imo.position = imo_base
	imo.scale = Vector3.ONE
	imo.rotation = Vector3.ZERO
	imo.modulate.a = 1.0
	var a := imo_alto
	var tw := create_tween()
	tween_imo = tw
	match nombre:
		"salta":
			tw.tween_property(imo, "position:y", imo_base.y + 0.06 * a, 0.16).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
			tw.tween_property(imo, "position:y", imo_base.y, 0.38).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BOUNCE)
		"tiembla":
			for x in [-0.03, 0.03, -0.022, 0.018, -0.01, 0.0]:
				tw.tween_property(imo, "position:x", imo_base.x + x * a, 0.08)
		"ladea":
			tw.tween_property(imo, "rotation:z", deg_to_rad(5), 0.35).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
			tw.tween_interval(0.4)
			tw.tween_property(imo, "rotation:z", 0.0, 0.3)
		"asiente":
			tw.tween_property(imo, "position:y", imo_base.y - 0.025 * a, 0.25)
			tw.tween_property(imo, "position:y", imo_base.y, 0.4).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
		"empuja":
			tw.tween_property(imo, "scale", Vector3.ONE * 1.07, 0.2).set_ease(Tween.EASE_OUT)
			tw.tween_property(imo, "scale", Vector3.ONE, 0.3)
		"saluda":
			imo.position.y = imo_base.y - 0.16 * a
			imo.modulate.a = 0.0
			tw.set_parallel(true)
			tw.tween_property(imo, "position:y", imo_base.y, 0.8).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
			tw.tween_property(imo, "modulate:a", 1.0, 0.4)
		_:
			tw.tween_interval(0.01)


func _reaccion(momento: String, ms := 2600) -> void:
	var cara: Array = CARAS_IMO.get(momento, ["", "", 0, false])
	var opciones: Array = FRASES.get(momento, FRASES.espera)
	var frase: String = opciones.pick_random()
	if frase == ultima_frase and opciones.size() > 1:
		for f in opciones:
			if f != ultima_frase:
				frase = f
	ultima_frase = frase
	_gesto(cara[0])
	v.globo = frase
	t_globo = Time.get_ticks_msec() + ms
	v.emote = cara[1]
	t_emote = Time.get_ticks_msec() + 1500 if cara[1] != "" else 0
	if cara[2] > 0:
		imo_ojos_hasta = Time.get_ticks_msec() + int(cara[2])
	_pintar()
	if cara[3]:
		_gota()


func _gota() -> void:
	var y_borde := _en_pantalla(Vector3(0, 0.035, BORDE)).y
	var lado_imo := 0.76 * tam.y
	var sb := _estilo(c_celeste, 1.8 * u, 0.5 * u, c_tinta)
	sb.corner_radius_top_left = 0
	var g := _panel(ui, Vector2(tam.x / 2.0 - lado_imo / 2.0, y_borde - 0.62 * lado_imo) + Vector2(0.70, 0.33) * lado_imo, Vector2(3.6, 3.6) * u, sb)
	g.rotation = deg_to_rad(45)
	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(g, "position:y", g.position.y + 6 * u, 1.2).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	tw.tween_property(g, "modulate:a", 0.0, 0.4).set_delay(0.8)
	tw.chain().tween_callback(g.queue_free)


# ---------------------------------------------------------------- el choque de prueba

func _lista(a: Array) -> String:
	if a.size() == 1:
		return str(a[0])
	var partes: Array = a.slice(0, a.size() - 1).map(func(x): return str(x))
	return ", ".join(partes) + " y " + str(a[a.size() - 1])


func _plural(cuantos: int, uno: String, varios: String) -> String:
	return "%d %s" % [cuantos, uno if cuantos == 1 else varios]


func _poner_fase(f: String) -> void:
	fase = f
	_js("window.__fase = '%s'" % f)


func _nueva_ronda() -> void:
	ronda += 1
	_poner_fase("espera")
	var cuantos: Array = POR_RONDA[(ronda - 1) % POR_RONDA.size()]
	# Servidor de mentira: en el juego real este paso lo hace el servidor del local, ANTES de lanzar.
	decision = {"mios": [], "rival": []}
	for i in cuantos[0]:
		decision.mios.append(randi_range(1, 6))
	for i in cuantos[1]:
		decision.rival.append(randi_range(1, 6))
	_recoger_dados()
	v.total_yo = ""
	v.total_rival = ""
	v.cartel = ""
	v.decidido = "Ya decidido: %s" % _lista(decision.mios)
	v.ok = false
	v.boton = "Lanzar %s" % _plural(cuantos[0], "dado", "dados")
	v.boton_activo = true
	_js("window.__decision = '%s'" % JSON.stringify(decision))
	_reaccion("inicio" if ronda == 1 else "espera", 3200)


func _suma(a: Array) -> int:
	var s := 0
	for x in a:
		s += x
	return s


func _marca(lado: String, cuantos: int, fila: float) -> Vector3:
	var max_x := -10.0
	for i in cuantos:
		max_x = maxf(max_x, dados[lado][i].position.x)
	return Vector3(max_x + 0.33, 0.02, fila)


func _jugar() -> void:
	if fase != "espera":
		return
	_poner_fase("jugando")
	v.boton_activo = false
	_pintar()
	await _lanzar("yo", decision.mios)
	var total_yo := _suma(decision.mios)
	var cayeron := []
	for i in decision.mios.size():
		cayeron.append(_cara_arriba(dados.yo[i].quaternion))
	var igual: bool = cayeron == decision.mios
	marca_yo = _marca("yo", decision.mios.size(), FILA_MIA)
	v.total_yo = str(total_yo)
	v.decidido = "Ya decidido: %s · %s" % [_lista(decision.mios), "cayó igual" if igual else "NO coincidió"]
	v.ok = igual
	_pintar()
	await get_tree().create_timer(0.35).timeout
	_reaccion("piensa", 1500)
	await get_tree().create_timer(1.0).timeout
	_reaccion("tira", 1400)
	await _lanzar("rival", decision.rival)
	var total_rival := _suma(decision.rival)
	marca_rival = _marca("rival", decision.rival.size(), FILA_RIVAL)
	v.total_rival = str(total_rival)
	_pintar()
	await get_tree().create_timer(0.45).timeout

	var dif := total_yo - total_rival
	if dif == 0:
		v.cartel = "Empate: %d a %d" % [total_yo, total_rival]
		v.cartel_clase = "empate"
		_reaccion("empate_choque")
	elif dif > 0:
		vida_rival -= dif
		v.cartel = "¡Ganaste el choque! %d a %d" % [total_yo, total_rival]
		v.cartel_clase = "gano"
		_flotar("−%d" % dif, Vector2(tam.x / 2.0, tam.y * 0.22))
		_reaccion("pierde" if vida_rival <= 0 else ("vida_baja" if vida_rival <= VIDA_IMO * 0.35 else "pierde_choque"), 3200)
	else:
		vida_yo += dif
		v.cartel = "Gana Imo: %d a %d" % [total_rival, total_yo]
		v.cartel_clase = "pierdo"
		_flotar("−%d" % (-dif), Vector2(24 * u, tam.y - 36 * u))
		_reaccion("gana" if vida_yo <= 0 else "gana_choque", 3200)
	_pintar()
	await get_tree().create_timer(0.9).timeout
	if vida_yo <= 0 or vida_rival <= 0:
		v.fin = "¡Ganaste!" if vida_rival <= 0 else "Perdiste"
		v.fin_texto = ("Dejaste a Imo sin vida en %s." if vida_rival <= 0 else "Imo te dejó sin vida en %s.") % _plural(ronda, "choque", "choques")
		_poner_fase("fin")
	else:
		v.boton = "Siguiente choque"
		v.boton_activo = true
		_poner_fase("siguiente")
	_pintar()


func _al_tocar_boton() -> void:
	if fase == "siguiente":
		_nueva_ronda()
	elif fase == "espera":
		_jugar()


func _otra_vez() -> void:
	v.fin = ""
	ronda = 0
	vida_yo = VIDA_MIA
	vida_rival = VIDA_IMO
	_nueva_ronda()
