"""
Convert raw Overpass OSM JSON (nodes + ways) into a clean, topologically
simplified directed street graph for Greater Noida (GISTALL Section VI):
- Splits bi-directional ways into two directed edges (u -> v and v -> u)
- Respects oneway=yes / oneway=-1 / junction=roundabout / motorway rules
- Contracts degree-2 intermediate geometry nodes while preserving exact road length
- Computes compressed binary footprint (delta-encoded edges + quantized coords)
"""

from __future__ import annotations

import json
import math
import struct
import zlib
from collections import defaultdict
from pathlib import Path

RAW_OVERPASS = Path(
    r"C:\Users\Thoma\.gemini\antigravity\brain\0e1ab609-5c17-4fa1-b284-d7c8e29c489c\scratch\overpass_gn.json"
)
OUT_GRAPH = Path(
    r"e:\ON-ROAD VEHICLE BREAKDOWN ASSISTANCE SYSTEMS\backend\app\data\greater_noida_osm_graph.json"
)

HIGHWAY_BASE_SPEED_KMH = {
    "motorway": 80.0,
    "motorway_link": 55.0,
    "trunk": 65.0,
    "trunk_link": 45.0,
    "primary": 42.0,
    "primary_link": 35.0,
    "secondary": 34.0,
    "secondary_link": 28.0,
    "tertiary": 28.0,
    "tertiary_link": 24.0,
    "unclassified": 24.0,
    "residential": 20.0,
}

HIGHWAY_ENV = {
    "motorway": "motorway",
    "motorway_link": "motorway",
    "trunk": "motorway",
    "trunk_link": "motorway",
    "primary": "urban",
    "primary_link": "urban",
    "secondary": "urban",
    "secondary_link": "urban",
    "tertiary": "urban",
    "tertiary_link": "urban",
    "unclassified": "remote",
    "residential": "urban",
}


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def main() -> None:
    raw = json.loads(RAW_OVERPASS.read_text(encoding="utf-8"))
    raw_nodes: dict[int, tuple[float, float]] = {}
    ways: list[dict] = []

    for el in raw.get("elements", []):
        if el.get("type") == "node":
            raw_nodes[el["id"]] = (float(el["lat"]), float(el["lon"]))
        elif el.get("type") == "way" and len(el.get("nodes", [])) >= 2:
            ways.append(el)

    # Count node incidence across ways to detect intersections & endpoints
    way_count: dict[int, int] = defaultdict(int)
    for w in ways:
        nds = w["nodes"]
        for i, nid in enumerate(nds):
            way_count[nid] += 1
            if i == 0 or i == len(nds) - 1:
                way_count[nid] += 1  # Keep way endpoints

    # Simplify ways by contracting interior degree-2 shape nodes while accumulating length
    directed_edges: list[tuple[int, int, float, float, str]] = []
    used_node_ids: set[int] = set()

    for w in ways:
        tags = w.get("tags", {})
        hw = tags.get("highway", "residential")
        if hw not in HIGHWAY_BASE_SPEED_KMH:
            continue
        base_speed = HIGHWAY_BASE_SPEED_KMH[hw]
        env_cls = HIGHWAY_ENV[hw]

        oneway_tag = (tags.get("oneway") or "").lower()
        junction_tag = (tags.get("junction") or "").lower()
        if oneway_tag in ("yes", "1", "true") or hw in ("motorway", "motorway_link") or junction_tag == "roundabout":
            forward, backward = True, False
        elif oneway_tag == "-1":
            forward, backward = False, True
        else:
            forward, backward = True, True

        nds = w["nodes"]
        seg_start = nds[0]
        acc_m = 0.0
        for i in range(1, len(nds)):
            prev_id, curr_id = nds[i - 1], nds[i]
            if prev_id not in raw_nodes or curr_id not in raw_nodes:
                continue
            p1, p2 = raw_nodes[prev_id], raw_nodes[curr_id]
            acc_m += haversine_m(p1[0], p1[1], p2[0], p2[1])
            is_anchor = (i == len(nds) - 1) or (way_count[curr_id] > 1)
            if is_anchor and seg_start != curr_id and acc_m > 0.5:
                used_node_ids.add(seg_start)
                used_node_ids.add(curr_id)
                if forward:
                    directed_edges.append((seg_start, curr_id, acc_m, base_speed, env_cls))
                if backward:
                    directed_edges.append((curr_id, seg_start, acc_m, base_speed, env_cls))
                seg_start = curr_id
                acc_m = 0.0

    # Keep Largest Strongly Connected Component (approximate via Tarjan)
    adj_tmp: dict[int, list[int]] = defaultdict(list)
    for u, v, *_ in directed_edges:
        adj_tmp[u].append(v)

    index_counter = 0
    indices: dict[int, int] = {}
    lowlink: dict[int, int] = {}
    stack: list[int] = []
    on_stack: set[int] = set()
    sccs: list[set[int]] = []

    # Iterative Tarjan SCC to avoid recursion depth limits
    for start in list(used_node_ids):
        if start in indices:
            continue
        call_stack: list[tuple[int, int]] = [(start, 0)]
        indices[start] = lowlink[start] = index_counter
        index_counter += 1
        stack.append(start)
        on_stack.add(start)

        while call_stack:
            v, ni = call_stack[-1]
            nbrs = adj_tmp.get(v, [])
            if ni < len(nbrs):
                call_stack[-1] = (v, ni + 1)
                w_id = nbrs[ni]
                if w_id not in indices:
                    indices[w_id] = lowlink[w_id] = index_counter
                    index_counter += 1
                    stack.append(w_id)
                    on_stack.add(w_id)
                    call_stack.append((w_id, 0))
                elif w_id in on_stack:
                    lowlink[v] = min(lowlink[v], indices[w_id])
            else:
                call_stack.pop()
                if call_stack:
                    parent = call_stack[-1][0]
                    lowlink[parent] = min(lowlink[parent], lowlink[v])
                if lowlink[v] == indices[v]:
                    comp: set[int] = set()
                    while True:
                        w_id = stack.pop()
                        on_stack.remove(w_id)
                        comp.add(w_id)
                        if w_id == v:
                            break
                    sccs.append(comp)

    largest_scc = max(sccs, key=len) if sccs else set()
    scc_sorted = sorted(largest_scc)
    id_map = {osm_id: idx for idx, osm_id in enumerate(scc_sorted)}

    nodes_out = [
        [round(raw_nodes[osm_id][0], 6), round(raw_nodes[osm_id][1], 6)]
        for osm_id in scc_sorted
    ]

    # Deduplicate parallel directed edges keeping minimum length
    best_edges: dict[tuple[int, int], tuple[float, float, str]] = {}
    oneway_count = 0
    for u, v, length_m, speed_kmh, env_cls in directed_edges:
        if u in id_map and v in id_map:
            ui, vi = id_map[u], id_map[v]
            if ui == vi:
                continue
            prev = best_edges.get((ui, vi))
            if prev is None or length_m < prev[0]:
                best_edges[(ui, vi)] = (round(length_m, 1), speed_kmh, env_cls)

    for (ui, vi) in best_edges:
        if (vi, ui) not in best_edges:
            oneway_count += 1

    # Edge list: [u, v, length_m, base_speed_kmh, env_code (0=urban,1=motorway,2=remote)]
    env_code_map = {"urban": 0, "motorway": 1, "remote": 2}
    edges_out = [
        [u, v, val[0], val[1], env_code_map[val[2]]]
        for (u, v), val in best_edges.items()
    ]

    lats = [p[0] for p in nodes_out]
    lngs = [p[1] for p in nodes_out]

    # Compute compact delta-encoded + zlib compressed binary footprint (Paper Section VI)
    buf = bytearray()
    prev_lat_q, prev_lon_q = 0, 0
    for lat, lon in nodes_out:
        lq, lnq = int(round(lat * 1_000_000)), int(round(lon * 1_000_000))
        buf.extend(struct.pack("<ii", lq - prev_lat_q, lnq - prev_lon_q))
        prev_lat_q, prev_lon_q = lq, lnq
    for u, v, lm, spd, ec in edges_out:
        buf.extend(struct.pack("<IIHHB", u, v, min(65535, int(round(lm))), int(spd), ec))
    compressed_bytes = len(zlib.compress(bytes(buf), level=9))

    payload = {
        "region": "Greater Noida / Knowledge Park / Pari Chowk (Real OpenStreetMap)",
        "bbox": {
            "min_lat": round(min(lats), 6),
            "max_lat": round(max(lats), 6),
            "min_lng": round(min(lngs), 6),
            "max_lng": round(max(lngs), 6),
        },
        "stats": {
            "raw_osm_nodes": len(raw_nodes),
            "raw_osm_ways": len(ways),
            "graph_nodes": len(nodes_out),
            "directed_edges": len(edges_out),
            "oneway_directed_edges": oneway_count,
            "compressed_binary_bytes": compressed_bytes,
            "compressed_kb": round(compressed_bytes / 1024.0, 2),
        },
        "nodes": nodes_out,
        "edges": edges_out,
    }

    OUT_GRAPH.parent.mkdir(parents=True, exist_ok=True)
    OUT_GRAPH.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print("Built real OSM graph:", json.dumps(payload["stats"], indent=2))
    print("JSON size KB:", round(OUT_GRAPH.stat().st_size / 1024.0, 2))


if __name__ == "__main__":
    main()
