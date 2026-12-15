@tool
extends EditorScenePostImport
# Copy this file into a Godot project. Select an exported character in the
# FileSystem dock, open the Import tab, set Import Script > Path to this file,
# and press Reimport. It turns on the painted colors that hair and clothing
# use, and makes the clips marked "Loop" in Character Studio repeat.

func _post_import(scene: Node) -> Object:
	var loops: Array = []
	for node in [scene] + scene.find_children("*", "", true, false):
		var extras = node.get_meta("extras", {})
		if extras is Dictionary and extras.get("characterStudio") is Dictionary:
			loops = extras.characterStudio.get("loops", [])
	for player in scene.find_children("*", "AnimationPlayer", true, false):
		for clip in player.get_animation_list():
			if String(clip) in loops:
				player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	for item in scene.find_children("*", "MeshInstance3D", true, false) + scene.find_children("*", "ImporterMeshInstance3D", true, false):
		for surface in item.mesh.get_surface_count():
			var material = item.mesh.get_surface_material(surface) if item is ImporterMeshInstance3D else item.get_active_material(surface)
			var arrays: Array = item.mesh.get_surface_arrays(surface) if item is ImporterMeshInstance3D else item.mesh.surface_get_arrays(surface)
			if material is BaseMaterial3D and arrays[Mesh.ARRAY_COLOR] != null:
				material.vertex_color_use_as_albedo = true
	return scene