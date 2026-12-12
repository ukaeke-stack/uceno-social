#!/usr/bin/env python3
"""Provider-neutral intake gate for complete UCENO whole-building asset candidates.

This validates metadata and, when claimed, local file integrity. It never downloads,
approves, visually reviews, or imports an asset.
"""
from __future__ import annotations

import argparse
import base64
import binascii
import hashlib
import json
import re
import struct
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

BUILDING_TERMS = (
    "building", "house", "villa", "cottage", "apartment", "tower", "office", "hotel",
    "campus", "terminal", "factory", "warehouse", "school", "hospital",
    "library", "museum", "market", "mosque", "church", "arena", "station",
    "resort", "lodge", "lighthouse", "theatre", "theater", "civic centre", "civic center",
)
REJECT_TERMS = (
    "modular", "facade", "façade", "panel", "module", "kit", "component",
    "section", "wall", "door", "window", "roof", "stair", "fence", "canopy",
    "shopfront", "shop front", "fire escape", "staging tower", "chair", "desk",
    "table", "bench", "furniture", "shelf", "cabinet", "lamp", "bollard",
    "paving", "tile", "curb", "road barrier",
)
DOWNLOADED_STATES = {"downloaded_verified", "technical_review_passed"}


def _has_term(text: str, terms: tuple[str, ...]) -> bool:
    normalized = re.sub(r"[_-]+", " ", text.lower())
    return any(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", normalized) for term in terms)


def _https(value: Any) -> bool:
    try:
        parsed = urlparse(value)
        return parsed.scheme == "https" and bool(parsed.netloc)
    except (TypeError, ValueError):
        return False



def validate_glb_structure(path: Path) -> list[str]:
    """Validate the downloaded file as a self-contained glTF 2.0 binary container.

The intake gate rejects metadata-only claims, malformed containers, invalid vertex layouts, out-of-bounds geometry accessors, external texture dependencies, misaligned buffer views, invalid triangle index accessors, embedded image MIME signatures, and malformed test payloads.
"""
    errors: list[str] = []
    try:
        size = path.stat().st_size
        if size < 20:
            return ["file: GLB is too small to contain a header and JSON chunk"]
        with path.open("rb") as stream:
            header = stream.read(12)
            magic, version, declared_length = struct.unpack("<4sII", header)
            if magic != b"glTF":
                return ["file: downloaded asset is not a GLB container"]
            if version != 2:
                return ["file: only binary glTF version 2 is accepted"]
            if declared_length != size:
                return ["file: GLB declared length does not match actual file size"]

            chunks = []
            consumed = 12
            while consumed < size:
                chunk_header = stream.read(8)
                if len(chunk_header) != 8:
                    return ["file: truncated GLB chunk header"]
                chunk_length, chunk_type = struct.unpack("<II", chunk_header)
                consumed += 8
                if chunk_length == 0 or chunk_length % 4 or consumed + chunk_length > size:
                    return ["file: invalid or truncated GLB chunk length"]
                payload = stream.read(chunk_length)
                if len(payload) != chunk_length:
                    return ["file: truncated GLB chunk payload"]
                chunks.append((chunk_type, payload))
                consumed += chunk_length

        if not chunks or chunks[0][0] != 0x4E4F534A:
            return ["file: first GLB chunk must be JSON"]
        if sum(kind == 0x4E4F534A for kind, _ in chunks) != 1:
            return ["file: GLB must contain exactly one JSON chunk"]
        if sum(kind == 0x004E4942 for kind, _ in chunks) > 1:
            return ["file: GLB may contain at most one BIN chunk"]
        if any(kind not in {0x4E4F534A, 0x004E4942} for kind, _ in chunks):
            return ["file: unsupported GLB chunk type"]

        try:
            document = json.loads(chunks[0][1].decode("utf-8").rstrip(" \t\r\n\0"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return ["file: GLB JSON chunk is invalid"]
        if not isinstance(document, dict) or not isinstance(document.get("asset"), dict) or document["asset"].get("version") != "2.0":
            return ["file: GLB JSON must declare glTF asset version 2.0"]

        buffers = document.get("buffers", [])
        binary_chunks = [payload for kind, payload in chunks if kind == 0x004E4942]
        extensions_used = document.get("extensionsUsed", [])
        extensions_required = document.get("extensionsRequired", [])
        if not isinstance(buffers, list) or not buffers:
            return ["file: GLB must declare its embedded binary buffer"]
        if not isinstance(extensions_used, list) or not isinstance(extensions_required, list):
            return ["file: glTF extension declarations must be arrays"]
        if not binary_chunks:
            return ["file: GLB is missing its embedded BIN chunk"]
        primary_buffer = buffers[0]
        if not isinstance(primary_buffer, dict) or "uri" in primary_buffer:
            return ["file: first GLB buffer must be the embedded BIN buffer"]
        if (not isinstance(primary_buffer.get("byteLength"), int)
                or isinstance(primary_buffer.get("byteLength"), bool)
                or primary_buffer["byteLength"] <= 0
                or primary_buffer["byteLength"] > len(binary_chunks[0])):
            return ["file: embedded buffer declaration does not match a valid BIN chunk"]
        if len(binary_chunks[0]) - primary_buffer["byteLength"] > 3:
            return ["file: GLB BIN chunk has more than the permitted alignment padding"]

        meshopt_fallback_buffers: set[int] = set()
        for buffer_index, buffer in enumerate(buffers[1:], start=1):
            extension = buffer.get("extensions", {}).get("EXT_meshopt_compression") if isinstance(buffer, dict) and isinstance(buffer.get("extensions", {}), dict) else None
            if (not isinstance(buffer, dict) or "uri" in buffer
                    or not isinstance(buffer.get("byteLength"), int)
                    or isinstance(buffer.get("byteLength"), bool)
                    or buffer["byteLength"] <= 0
                    or not isinstance(extension, dict) or extension.get("fallback") is not True):
                return ["file: additional GLB buffers must be URI-free EXT_meshopt_compression fallback placeholders"]
            meshopt_fallback_buffers.add(buffer_index)
        if meshopt_fallback_buffers and (
                "EXT_meshopt_compression" not in extensions_used
                or "EXT_meshopt_compression" not in extensions_required):
            return ["file: URI-free meshopt fallback buffers require EXT_meshopt_compression in extensionsUsed and extensionsRequired"]

        images = document.get("images", [])
        if not isinstance(images, list) or not images:
            return ["file: building GLB must contain at least one embedded image texture"]
        for image in images:
            if not isinstance(image, dict):
                return ["file: GLB image entry must be an object"]
            image_uri = image.get("uri")
            if isinstance(image_uri, str):
                if not image_uri.startswith("data:"):
                    return ["file: external image URIs are not accepted; embed textures in the GLB"]
                header, separator, encoded_data = image_uri.partition(",")
                if (not separator or not re.fullmatch(
                        r"data:image/(png|jpeg|ktx2);base64", header, re.IGNORECASE)):
                    return ["file: embedded image data URI must be base64 PNG, JPEG or KTX2"]
                try:
                    image_bytes = base64.b64decode(encoded_data, validate=True)
                except (binascii.Error, ValueError):
                    return ["file: embedded image data URI contains invalid base64"]
                mime_type = header[5:].split(";", 1)[0].lower()
                if mime_type == "image/ktx2":
                    if len(image_bytes) < 80 or not image_bytes.startswith(bytes((
                            0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A))):
                        return ["file: embedded KTX2 image has an invalid identifier or truncated header"]
                    header_fields = struct.unpack("<9I", image_bytes[12:48])
                    if header_fields[2] <= 0 or header_fields[3] <= 0 or header_fields[6] not in (1, 6) or header_fields[7] <= 0:
                        return ["file: embedded KTX2 image has invalid dimensions, face count or level count"]
                else:
                    valid_signature = (
                        image_bytes.startswith(bytes((0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)))
                        if mime_type == "image/png"
                        else image_bytes.startswith(bytes((0xFF, 0xD8, 0xFF)))
                    )
                    if not valid_signature:
                        return ["file: embedded image bytes do not match their declared PNG/JPEG MIME type"]
                continue
            image_view = image.get("bufferView")
            mime_type = image.get("mimeType")
            if (not isinstance(image_view, int) or isinstance(image_view, bool)
                    or image_view < 0 or mime_type not in ("image/png", "image/jpeg", "image/ktx2")):
                return ["file: bufferView-backed images require a valid bufferView and PNG/JPEG/KTX2 mimeType"]

        buffer_views = document.get("bufferViews", [])
        if not isinstance(buffer_views, list):
            return ["file: GLB bufferViews must be an array"]
        referenced_fallback_buffers: set[int] = set()
        for view in buffer_views:
            if not isinstance(view, dict):
                return ["file: every bufferView must be an object"]
            buffer_index = view.get("buffer")
            if (not isinstance(buffer_index, int) or isinstance(buffer_index, bool)
                    or not 0 <= buffer_index < len(buffers)):
                return ["file: bufferView references a missing buffer"]
            offset = view.get("byteOffset", 0)
            length = view.get("byteLength")
            if (not isinstance(offset, int) or isinstance(offset, bool) or offset < 0
                    or offset % 4 != 0
                    or not isinstance(length, int) or isinstance(length, bool) or length <= 0):
                return ["file: bufferView has invalid or misaligned byteOffset/byteLength"]
            stride = view.get("byteStride")
            if stride is not None and (
                    not isinstance(stride, int) or isinstance(stride, bool)
                    or stride < 4 or stride > 252 or stride % 4 != 0):
                return ["file: bufferView byteStride must be a multiple of four from 4 through 252"]
            if offset + length > buffers[buffer_index]["byteLength"]:
                return ["file: bufferView extends beyond its declared buffer"]
            meshopt = view.get("extensions", {}).get("EXT_meshopt_compression") if isinstance(view.get("extensions", {}), dict) else None
            if buffer_index in meshopt_fallback_buffers:
                referenced_fallback_buffers.add(buffer_index)
                if not isinstance(meshopt, dict):
                    return ["file: meshopt fallback bufferViews must declare EXT_meshopt_compression"]
            if isinstance(meshopt, dict):
                compressed_buffer = meshopt.get("buffer")
                compressed_offset = meshopt.get("byteOffset", 0)
                compressed_length = meshopt.get("byteLength")
                compressed_stride = meshopt.get("byteStride")
                compressed_count = meshopt.get("count")
                if (not isinstance(compressed_buffer, int) or isinstance(compressed_buffer, bool)
                        or not 0 <= compressed_buffer < len(buffers)
                        or compressed_buffer in meshopt_fallback_buffers
                        or not isinstance(compressed_offset, int) or isinstance(compressed_offset, bool)
                        or compressed_offset < 0 or compressed_offset % 4 != 0
                        or not isinstance(compressed_length, int) or isinstance(compressed_length, bool)
                        or compressed_length <= 0
                        or not isinstance(compressed_stride, int) or isinstance(compressed_stride, bool)
                        or compressed_stride <= 0
                        or not isinstance(compressed_count, int) or isinstance(compressed_count, bool)
                        or compressed_count <= 0
                        or meshopt.get("mode") not in {"ATTRIBUTES", "TRIANGLES", "INDICES"}):
                    return ["file: EXT_meshopt_compression bufferView metadata is invalid"]
                if compressed_offset + compressed_length > buffers[compressed_buffer]["byteLength"]:
                    return ["file: EXT_meshopt_compression data extends beyond its source buffer"]
        if referenced_fallback_buffers != meshopt_fallback_buffers:
            return ["file: every meshopt fallback buffer must be referenced by a compressed bufferView"]

        has_ktx2 = False
        for image in images:
            image_view = image.get("bufferView")
            if image_view is not None:
                if (not isinstance(image_view, int) or isinstance(image_view, bool)
                        or image_view < 0 or image_view >= len(buffer_views)):
                    return ["file: embedded image references a missing bufferView"]
                view = buffer_views[image_view]
                if view.get("buffer") != 0:
                    return ["file: embedded images must reside in the GLB BIN buffer, not a meshopt fallback buffer"]
                image_start = view.get("byteOffset", 0)
                image_end = image_start + view["byteLength"]
                image_bytes = binary_chunks[0][image_start:image_end]
                mime_type = image["mimeType"]
                if mime_type == "image/ktx2":
                    has_ktx2 = True
                    if len(image_bytes) < 80 or not image_bytes.startswith(bytes((
                            0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A))):
                        return ["file: embedded KTX2 image has an invalid identifier or truncated header"]
                    header_fields = struct.unpack("<9I", image_bytes[12:48])
                    if header_fields[2] <= 0 or header_fields[3] <= 0 or header_fields[6] not in (1, 6) or header_fields[7] <= 0:
                        return ["file: embedded KTX2 image has invalid dimensions, face count or level count"]
                else:
                    valid_signature = (
                        image_bytes.startswith(bytes((0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)))
                        if mime_type == "image/png"
                        else image_bytes.startswith(bytes((0xFF, 0xD8, 0xFF)))
                    )
                    if not valid_signature:
                        return ["file: embedded image bytes do not match their declared PNG/JPEG MIME type"]
            elif isinstance(image.get("uri"), str) and image["uri"].lower().startswith("data:image/ktx2;"):
                has_ktx2 = True

        textures = document.get("textures", [])
        materials = document.get("materials", [])
        if not isinstance(textures, list) or not textures:
            return ["file: building GLB must contain at least one texture"]
        if not isinstance(materials, list) or not materials:
            return ["file: building GLB must contain at least one material using a texture"]
        extensions_used = document.get("extensionsUsed", [])
        extensions_required = document.get("extensionsRequired", [])
        if not isinstance(extensions_used, list) or not isinstance(extensions_required, list):
            return ["file: glTF extension declarations must be arrays"]

        referenced_images: set[int] = set()
        basisu_images: set[int] = set()
        for texture in textures:
            if not isinstance(texture, dict):
                return ["file: GLB texture entry must be an object"]
            source = texture.get("source")
            basisu = texture.get("extensions", {}).get("KHR_texture_basisu") if isinstance(texture.get("extensions", {}), dict) else None
            basisu_source = basisu.get("source") if isinstance(basisu, dict) else None
            if source is not None:
                if not isinstance(source, int) or isinstance(source, bool) or not 0 <= source < len(images):
                    return ["file: texture references a missing image source"]
                referenced_images.add(source)
            if basisu_source is not None:
                if not isinstance(basisu_source, int) or isinstance(basisu_source, bool) or not 0 <= basisu_source < len(images):
                    return ["file: KHR_texture_basisu references a missing image source"]
                referenced_images.add(basisu_source)
                basisu_images.add(basisu_source)
            if source is None and basisu_source is None:
                return ["file: texture must reference an embedded image source"]
        if referenced_images != set(range(len(images))):
            return ["file: every embedded image must be referenced by a texture"]
        ktx2_images = {
            index for index, image in enumerate(images)
            if image.get("mimeType") == "image/ktx2"
            or (isinstance(image.get("uri"), str)
                and image["uri"].lower().startswith("data:image/ktx2;"))
        }
        if not ktx2_images.issubset(basisu_images):
            return ["file: every KTX2 image must be referenced through KHR_texture_basisu"]
        if has_ktx2:
            if "KHR_texture_basisu" not in extensions_used:
                return ["file: KTX2 images require KHR_texture_basisu in extensionsUsed"]
            if any(image.get("mimeType") == "image/ktx2" or (
                    isinstance(image.get("uri"), str) and image["uri"].lower().startswith("data:image/ktx2;"))
                    for image in images):
                for texture in textures:
                    basisu = texture.get("extensions", {}).get("KHR_texture_basisu") if isinstance(texture.get("extensions", {}), dict) else None
                    if not isinstance(basisu, dict) or basisu.get("source") is None:
                        continue
                    if texture.get("source") is None and "KHR_texture_basisu" not in extensions_required:
                        return ["file: KTX2-only textures must declare KHR_texture_basisu in extensionsRequired"]

        material_texture_indices: set[int] = set()
        texture_slots = ("baseColorTexture", "metallicRoughnessTexture", "normalTexture",
                         "occlusionTexture", "emissiveTexture")
        for material in materials:
            if not isinstance(material, dict):
                return ["file: GLB material entry must be an object"]
            pbr = material.get("pbrMetallicRoughness", {})
            if isinstance(pbr, dict):
                for slot in ("baseColorTexture", "metallicRoughnessTexture"):
                    info = pbr.get(slot)
                    if isinstance(info, dict) and "index" in info:
                        index = info["index"]
                        if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < len(textures):
                            return ["file: material references a missing texture"]
                        material_texture_indices.add(index)
            for slot in ("normalTexture", "occlusionTexture", "emissiveTexture"):
                info = material.get(slot)
                if isinstance(info, dict) and "index" in info:
                    index = info["index"]
                    if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < len(textures):
                        return ["file: material references a missing texture"]
                    material_texture_indices.add(index)
        if not material_texture_indices:
            return ["file: building materials must reference at least one texture"]
        if not material_texture_indices.issubset(set(range(len(textures)))):
            return ["file: material texture reference is out of range"]

        meshes = document.get("meshes")
        accessors = document.get("accessors")
        if not isinstance(meshes, list) or not meshes or not isinstance(accessors, list):
            return ["file: GLB contains no inspectable mesh/accessor geometry"]
        has_triangles = False
        for mesh in meshes:
            if not isinstance(mesh, dict) or not isinstance(mesh.get("primitives"), list):
                continue
            for primitive in mesh["primitives"]:
                if not isinstance(primitive, dict) or primitive.get("mode", 4) != 4:
                    continue
                attributes = primitive.get("attributes")
                position_index = attributes.get("POSITION") if isinstance(attributes, dict) else None
                if isinstance(position_index, int) and 0 <= position_index < len(accessors):
                    accessor = accessors[position_index]
                    position_component = accessor.get("componentType") if isinstance(accessor, dict) else None
                    component_sizes = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
                    quantized_position_types = {5120, 5121, 5122, 5123}
                    position_size = component_sizes.get(position_component, 0) * 3
                    quantized_position = position_component in quantized_position_types
                    if (isinstance(accessor, dict)
                            and accessor.get("type") == "VEC3"
                            and position_component in ({5126} | quantized_position_types)
                            and isinstance(accessor.get("count"), int)
                            and not isinstance(accessor.get("count"), bool)
                            and accessor["count"] >= 3
                            and (not quantized_position or "KHR_mesh_quantization" in extensions_used)):
                        view_index = accessor.get("bufferView")
                        accessor_offset = accessor.get("byteOffset", 0)
                        component_size = component_sizes[position_component]
                        if (isinstance(view_index, int) and not isinstance(view_index, bool)
                                and 0 <= view_index < len(buffer_views)
                                and isinstance(accessor_offset, int)
                                and not isinstance(accessor_offset, bool)
                                and accessor_offset >= 0 and accessor_offset % component_size == 0):
                            view = buffer_views[view_index]
                            stride = view.get("byteStride", position_size)
                            required = accessor_offset + (accessor["count"] - 1) * stride + position_size
                            valid_stride = (
                                isinstance(stride, int) and not isinstance(stride, bool)
                                and stride >= position_size and stride <= 252
                                and (view.get("byteStride") is None or stride % 4 == 0)
                            )
                            valid_topology = accessor["count"] % 3 == 0
                            indices_index = primitive.get("indices")
                            if indices_index is not None:
                                if (not isinstance(indices_index, int) or isinstance(indices_index, bool)
                                        or not 0 <= indices_index < len(accessors)):
                                    valid_topology = False
                                else:
                                    index_accessor = accessors[indices_index]
                                    valid_topology = (
                                        isinstance(index_accessor, dict)
                                        and index_accessor.get("type") == "SCALAR"
                                        and isinstance(index_accessor.get("componentType"), int)
                                        and not isinstance(index_accessor.get("componentType"), bool)
                                        and index_accessor.get("componentType") in (5121, 5123, 5125)
                                        and isinstance(index_accessor.get("count"), int)
                                        and not isinstance(index_accessor.get("count"), bool)
                                        and index_accessor["count"] >= 3
                                        and index_accessor["count"] % 3 == 0
                                    )
                                    index_view_index = index_accessor.get("bufferView") if isinstance(index_accessor, dict) else None
                                    index_offset = index_accessor.get("byteOffset", 0) if isinstance(index_accessor, dict) else None
                                    if (valid_topology and isinstance(index_view_index, int)
                                            and not isinstance(index_view_index, bool)
                                            and 0 <= index_view_index < len(buffer_views)
                                            and isinstance(index_offset, int)
                                            and not isinstance(index_offset, bool) and index_offset >= 0):
                                        index_view = buffer_views[index_view_index]
                                        component_size = {5121: 1, 5123: 2, 5125: 4}[index_accessor["componentType"]]
                                        index_stride = index_view.get("byteStride", component_size)
                                        index_required = index_offset + index_accessor["count"] * index_stride
                                        valid_topology = (
                                            isinstance(index_stride, int) and not isinstance(index_stride, bool)
                                            and index_stride >= component_size
                                            and index_required <= index_view["byteLength"]
                                            and (index_view.get("byteOffset", 0) + index_offset) % component_size == 0
                                        )
                                    else:
                                        valid_topology = False
                            if valid_stride and valid_topology and required <= view["byteLength"]:
                                has_triangles = True
        if not has_triangles:
            return ["file: GLB contains no triangle-list mesh with a valid POSITION accessor"]
    except (OSError, struct.error, ValueError):
        errors.append("file: could not safely inspect GLB structure")
    return errors


def validate_candidate(item: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []

    def require(condition: bool, field: str, message: str) -> None:
        if not condition:
            errors.append(f"{field}: {message}")

    require(bool(str(item.get("id", "")).strip()), "id", "stable candidate id is required")
    require(str(item.get("provider", "")).strip().lower() in {"tevy", "3dassets.dev", "poly haven", "rail island", "other"},
            "provider", "provider must be identified")
    require(_https(item.get("source_url")), "source_url", "a direct HTTPS source page is required")
    require(str(item.get("license", "")).strip().upper() == "CC0-1.0",
            "license", "only explicit CC0-1.0 candidates enter this whole-building intake")
    require(_https(item.get("license_url")), "license_url", "an HTTPS licence evidence URL is required")

    title = str(item.get("title", "")).strip()
    category = str(item.get("category", "")).strip().lower()
    require(bool(title), "title", "source title is required")
    category_parts = category.split("/")
    category_is_whole_building = (
        len(category_parts) >= 2
        and category_parts[0:2] == ["architecture", "buildings"]
        and not any(part in {"component", "components", "part", "parts", "modular", "kit", "kits"}
                    for part in category_parts[2:])
    )
    require(category_is_whole_building,
            "category", "whole-building category must identify a complete building, not parts or components")
    require(_has_term(title, BUILDING_TERMS),
            "title", "title does not identify a complete building type")
    require(not _has_term(title, REJECT_TERMS),
            "title", "modular parts, kits, and building components are not whole-building candidates")

    state = item.get("state", "candidate")
    require(state in {"candidate", *DOWNLOADED_STATES},
            "state", "unsupported intake state")
    if state in DOWNLOADED_STATES:
        file_record = item.get("file", {})
        raw_path = file_record.get("path") if isinstance(file_record, dict) else None
        require(isinstance(raw_path, str) and bool(raw_path.strip()),
                "file.path", "downloaded state requires a local source file")
        if isinstance(raw_path, str) and raw_path.strip():
            relative = Path(raw_path)
            require(not relative.is_absolute() and ".." not in relative.parts and "\\" not in raw_path,
                    "file.path", "must be a relative POSIX path without traversal")
            if not relative.is_absolute() and ".." not in relative.parts and "\\" not in raw_path:
                resolved_root = root.resolve()
                try:
                    target = (resolved_root / relative).resolve()
                    target.relative_to(resolved_root)
                    require(target.is_file(), "file.path", "source file does not exist")
                    if target.is_file():
                        actual_size = target.stat().st_size
                        digest = hashlib.sha256(target.read_bytes()).hexdigest()
                        require(file_record.get("bytes") == actual_size,
                                "file.bytes", f"declared size does not match actual size ({actual_size})")
                        require(file_record.get("sha256") == digest,
                                "file.sha256", "checksum does not match source file")
                        for structural_error in validate_glb_structure(target):
                            errors.append(structural_error)
                except (OSError, RuntimeError, ValueError):
                    errors.append("file.path: resolved file must remain inside the source root")
        technical = item.get("technical", {})
        dimensions = technical.get("dimensions_m") if isinstance(technical, dict) else None
        require(isinstance(dimensions, list) and len(dimensions) == 3
                and all(isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 for v in dimensions),
                "technical.dimensions_m", "three positive measured dimensions are required")
        require(isinstance(technical, dict) and isinstance(technical.get("polygon_count"), int)
                and technical["polygon_count"] > 0,
                "technical.polygon_count", "positive measured polygon count is required")

    return errors


def validate_file(path: Path, source_root: Path) -> list[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [f"{path}: cannot read valid JSON: {exc}"]
    items = data if isinstance(data, list) else data.get("candidates") if isinstance(data, dict) else None
    if not isinstance(items, list):
        return [f"{path}: expected a JSON array or an object with a candidates array"]
    failures: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        prefix = f"{path}:candidates[{index}]"
        if not isinstance(item, dict):
            failures.append(f"{prefix}: candidate must be an object")
            continue
        candidate_id = str(item.get("id", "")).strip()
        if candidate_id and candidate_id in seen:
            failures.append(f"{prefix}.id: duplicate candidate id {candidate_id}")
        seen.add(candidate_id)
        failures.extend(f"{prefix}.{error}" for error in validate_candidate(item, source_root))
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd())
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    failures = [failure for path in args.files for failure in validate_file(path, args.source_root)]
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"Validated whole-building intake metadata in {len(args.files)} file(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
