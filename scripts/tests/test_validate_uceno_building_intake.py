import hashlib
import json
import struct
import tempfile
import unittest
from pathlib import Path

from scripts.validate_uceno_building_intake import validate_candidate, validate_file


def candidate(**updates):
    value = {
        "id": "tevy-house-001",
        "provider": "tevy",
        "source_url": "https://example.org/assets/house",
        "license": "CC0-1.0",
        "license_url": "https://example.org/license",
        "title": "Modern residential house",
        "category": "architecture/buildings/residential",
        "state": "candidate",
    }
    value.update(updates)
    return value


def make_glb(buffer_view_length=36, images=None, primitive_updates=None, indexed=False, ktx2_payload=None, ktx2_as_core_source=False, meshopt_fallback=False, quantized_position=False):
    primitive = {"attributes": {"POSITION": 0}, "material": 0}
    accessors = [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3"}]
    if indexed:
        primitive["indices"] = 1
        accessors.append({"bufferView": 0, "componentType": 5123, "count": 3, "type": "SCALAR"})
    primitive.update(primitive_updates or {})
    ktx2_identifier = bytes((0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A))
    if ktx2_payload is None:
        ktx2_payload = ktx2_identifier + struct.pack("<9I", 0, 1, 4, 4, 0, 0, 1, 1, 0) + struct.pack("<4IQQ", 0, 0, 0, 0, 0, 0)
    if images is None:
        images = [{"bufferView": 1, "mimeType": "image/ktx2"}]
    has_ktx2 = any(
        image.get("mimeType") == "image/ktx2"
        or (isinstance(image.get("uri"), str) and image["uri"].lower().startswith("data:image/ktx2;"))
        for image in images if isinstance(image, dict)
    )
    texture_records = []
    for index, image in enumerate(images):
        if image.get("mimeType") == "image/ktx2" or (
                isinstance(image.get("uri"), str) and image["uri"].lower().startswith("data:image/ktx2;")):
            if ktx2_as_core_source:
                texture_records.append({"source": index})
            else:
                texture_records.append({"extensions": {"KHR_texture_basisu": {"source": index}}})
        else:
            texture_records.append({"source": index})
    document = {
        "asset": {"version": "2.0"},
        "buffers": [{"byteLength": 36 + len(ktx2_payload)}],
        "bufferViews": [
            {"buffer": 0, "byteLength": buffer_view_length},
            {"buffer": 0, "byteOffset": 36, "byteLength": len(ktx2_payload)},
        ],
        "accessors": accessors,
        "meshes": [{"primitives": [primitive]}],
        "images": images,
        "textures": texture_records,
        "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}}],
    }
    if has_ktx2:
        document["extensionsUsed"] = ["KHR_texture_basisu"]
        document["extensionsRequired"] = ["KHR_texture_basisu"]
    if quantized_position:
        document["accessors"][0]["componentType"] = 5122
        document["extensionsUsed"].append("KHR_mesh_quantization")
        document["extensionsRequired"].append("KHR_mesh_quantization")
    if meshopt_fallback:
        document["buffers"] = [
            {"byteLength": 36 + len(ktx2_payload)},
            {"byteLength": buffer_view_length, "extensions": {"EXT_meshopt_compression": {"fallback": True}}},
        ]
        document["bufferViews"][0] = {
            "buffer": 1,
            "byteLength": buffer_view_length,
            "extensions": {
                "EXT_meshopt_compression": {
                    "buffer": 0,
                    "byteOffset": 0,
                    "byteLength": 36,
                    "byteStride": 12,
                    "count": 3,
                    "mode": "ATTRIBUTES",
                }
            },
        }
        document["extensionsUsed"].append("EXT_meshopt_compression")
        document["extensionsRequired"].append("EXT_meshopt_compression")
    encoded = json.dumps(document, separators=(",", ":")).encode("utf-8")
    encoded += b" " * ((4 - len(encoded) % 4) % 4)
    binary = b"\0" * 36 + ktx2_payload
    chunks = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
    chunks += struct.pack("<II", len(binary), 0x004E4942) + binary
    return struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks


class BuildingIntakeTests(unittest.TestCase):
    def test_valid_whole_building_candidate_passes(self):
        self.assertEqual(validate_candidate(candidate(), Path.cwd()), [])

    def test_accepts_cottage_as_building_type(self):
        item = candidate(title="Village Cottage")
        self.assertEqual(validate_candidate(item, Path.cwd()), [])

    def test_accepts_lighthouse_as_complete_civic_building(self):
        item = candidate(title="Lighthouse", category="architecture/buildings/civic")
        self.assertEqual(validate_candidate(item, Path.cwd()), [])

    def test_accepts_rail_island_provider(self):
        item = candidate(provider="rail island", source_url="https://factory.railisland.com/model/proc-building-hospital/", license_url="https://factory.railisland.com/category/building/")
        self.assertEqual(validate_candidate(item, Path.cwd()), [])

    def test_rejects_missing_license_evidence(self):
        item = candidate(license_url="")
        self.assertTrue(any("license_url" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_non_cc0_license(self):
        item = candidate(license="CC-BY-4.0")
        self.assertTrue(any("license" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_modular_facade(self):
        item = candidate(title="Modern modular facade building")
        self.assertTrue(any("components" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_office_furniture_mislabelled_as_building(self):
        item = candidate(title="Modern office desk building")
        self.assertTrue(any("components" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_building_part_category(self):
        item = candidate(category="architecture/buildings/components")
        self.assertTrue(any("category" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_description_only_building_signal(self):
        item = candidate(title="Concrete modular kit", description="A complete office building")
        self.assertTrue(any("title" in error for error in validate_candidate(item, Path.cwd())))

    def test_downloaded_state_requires_real_file_and_integrity(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb()
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={
                    "path": "house.glb",
                    "bytes": len(blob),
                    "sha256": hashlib.sha256(blob).hexdigest(),
                },
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_accepts_required_meshopt_fallback_buffer(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(meshopt_fallback=True)
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_accepts_meshopt_compressed_quantized_position_accessor(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(meshopt_fallback=True, quantized_position=True)
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_rejects_meshopt_fallback_buffer_without_required_extension(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(meshopt_fallback=True)
            raw = bytearray(blob)
            # The regression fixture's JSON is the first chunk; remove the required extension declaration.
            json_length = struct.unpack("<I", raw[12:16])[0]
            document = json.loads(bytes(raw[20:20 + json_length]).decode("utf-8").rstrip(" \\t\\r\\n\\0"))
            document["extensionsRequired"].remove("EXT_meshopt_compression")
            encoded = json.dumps(document, separators=(",", ":")).encode("utf-8")
            encoded += b" " * ((4 - len(encoded) % 4) % 4)
            binary_offset = 20 + json_length
            binary = bytes(raw[binary_offset:])
            rebuilt_chunks = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded + binary
            rebuilt = struct.pack("<4sII", b"glTF", 2, 12 + len(rebuilt_chunks)) + rebuilt_chunks
            (root / "house.glb").write_bytes(rebuilt)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(rebuilt), "sha256": hashlib.sha256(rebuilt).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertTrue(any("fallback buffers require EXT_meshopt_compression" in error for error in validate_candidate(item, root)))

    def test_accepts_embedded_ktx2_texture_with_basisu_extension(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb()
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_rejects_ktx2_image_referenced_only_as_core_texture_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(ktx2_as_core_source=True)
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("every KTX2 image must be referenced through KHR_texture_basisu" in error
                                for error in errors))

    def test_rejects_textureless_building_glb(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(images=[])
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("at least one embedded image texture" in error for error in errors))

    def test_rejects_malformed_embedded_ktx2_header(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(ktx2_payload=b"not-a-valid-ktx2-header".ljust(80, b"\0"))
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("invalid identifier or truncated header" in error for error in errors))

    def test_rejects_malformed_embedded_image_data_uri(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(images=[{"uri": "data:image/png;base64,%%%"}])
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("invalid base64" in error for error in errors))

    def test_rejects_embedded_image_with_mismatched_mime_signature(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(images=[{"uri": "data:image/png;base64,dGVzdA=="}])
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("do not match" in error for error in errors))

    def test_accepts_embedded_png_and_jpeg_with_matching_signatures(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for mime, payload in (
                ("image/png", "iVBORw0KGgo="),
                ("image/jpeg", "/9j/"),
            ):
                blob = make_glb(images=[{"uri": f"data:{mime};base64,{payload}"}])
                (root / "house.glb").write_bytes(blob)
                item = candidate(
                    state="downloaded_verified",
                    file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                    technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
                )
                self.assertEqual(validate_candidate(item, root), [])

    def test_rejects_buffer_view_image_without_mime_type(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(images=[{"bufferView": 0}])
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("mimeType" in error for error in errors))

    def test_rejects_buffer_view_image_with_mismatched_signature(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(images=[{"bufferView": 0, "mimeType": "image/png"}])
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("do not match" in error for error in errors))

    def test_accepts_indexed_triangle_when_buffer_view_byte_offset_is_omitted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            blob = make_glb(indexed=True)
            (root / "house.glb").write_bytes(blob)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_rejects_invalid_triangle_index_accessor_reference(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(primitive_updates={"indices": 99})
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("no triangle-list mesh" in error for error in errors))

    def test_rejects_external_texture_dependency(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(images=[{"uri": "textures/albedo.png"}])
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("external image URIs" in error for error in errors))

    def test_rejects_position_accessor_outside_buffer_view(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = make_glb(buffer_view_length=8)
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("no triangle-list mesh" in error for error in errors))

    def test_rejects_non_glb_bytes_even_when_hash_matches(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            invalid = b"this is definitely not a GLB container"
            (root / "house.glb").write_bytes(invalid)
            item = candidate(
                state="downloaded_verified",
                file={"path": "house.glb", "bytes": len(invalid), "sha256": hashlib.sha256(invalid).hexdigest()},
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            errors = validate_candidate(item, root)
            self.assertTrue(any("not a GLB container" in error for error in errors))

    def test_rejects_false_download_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(state="downloaded_verified", file={"path": "missing.glb"})
            errors = validate_candidate(item, Path(tmp))
            self.assertTrue(any("source file does not exist" in error for error in errors))

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(
                state="downloaded_verified",
                file={"path": "../outside.glb", "bytes": 1, "sha256": "0" * 64},
                technical={"dimensions_m": [1, 1, 1], "polygon_count": 1},
            )
            self.assertTrue(any("traversal" in error for error in validate_candidate(item, Path(tmp))))

    def test_rejects_duplicate_ids_in_inventory(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "candidates.json"
            path.write_text(json.dumps([candidate(), candidate()]), encoding="utf-8")
            errors = validate_file(path, Path(tmp))
            self.assertTrue(any("duplicate candidate id" in error for error in errors))


if ( __name__ == "__main__"):
    unittest.main()
