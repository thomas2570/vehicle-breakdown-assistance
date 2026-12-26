"""
Real OpenStreetMap Directed Street Network Router for Greater Noida (GISTALL Section IV-C & VI).

Loads the simplified directed OSM graph (3,723 intersections, 9,126 directed road
segments including 842 one-way edges) built from OpenStreetMap Overpass data and runs
time- & weather-dependent admissible A* (combining spherical Haversine with
ALT Triangle-Inequality landmark lower bounds) vs Dijkstra shortest-time routing.
"""

from __future__ import annotations

import heapq
import json
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

_GRAPH_PATH = Path(__file__).resolve().parent.parent / "data" / "greater_noida_osm_graph.json"

_ENV_NAMES = ("urban", "motorway", "remote")
_OSM_VMAX_KMH = 110.0


@dataclass(frozen=True)
class OsmGraphRouteResult:
    eta_minutes: float
    road_distance_km: float
    astar_nodes_explored: int
    dijkstra_nodes_explored: int
    path_node_count: int
    used_real_osm: bool


class OsmDirectedGraph:
    def __init__(self, payload: dict) -> None:
        self.region: str = payload.get("region", "Greater Noida OSM")
        self.bbox: dict[str, float] = payload["bbox"]
        self.stats: dict[str, float | int] = payload["stats"]
        self.nodes: list[list[float]] = payload["nodes"]
        self.edges: list[list] = payload["edges"]
        self.n_nodes = len(self.nodes)

        self.adj: list[list[tuple[int, float, float, int]]] = [[] for _ in range(self.n_nodes)]
        self._rev_adj: list[list[tuple[int, float, float, int]]] = [[] for _ in range(self.n_nodes)]
        for u, v, length_m, speed_kmh, env_code in self.edges:
            lm, spd, ec = float(length_m), float(speed_kmh), int(env_code)
            self.adj[u].append((v, lm, spd, ec))
            self._rev_adj[v].append((u, lm, spd, ec))

        # Spatial hash grid (~550m cells) for fast coordinate snapping
        self._grid: dict[tuple[int, int], list[int]] = {}
        for idx, (lat, lng) in enumerate(self.nodes):
            cell = (int(math.floor(lat / 0.005)), int(math.floor(lng / 0.005)))
            self._grid.setdefault(cell, []).append(idx)

        # Precompute 6 free-flow ALT landmarks (4 bounding corners + 2 core hubs)
        # Since tau(e,t) >= tau_0(e) * alpha_min * beta_weather, scaling free-flow
        # triangle-inequality bounds by alpha_min * beta_weather stays 100% admissible.
        lats = [p[0] for p in self.nodes]
        lngs = [p[1] for p in self.nodes]
        mid_lat = (min(lats) + max(lats)) / 2.0
        mid_lng = (min(lngs) + max(lngs)) / 2.0
        anchor_coords = [
            (max(lats), max(lngs)),
            (max(lats), min(lngs)),
            (min(lats), max(lngs)),
            (min(lats), min(lngs)),
            (mid_lat, max(lngs)),
            (mid_lat, min(lngs)),
        ]
        self._landmarks = list(dict.fromkeys(self.snap_node(la, lo) for la, lo in anchor_coords))
        self._lm_fwd = [self._freeflow_dijkstra(lm_id, self.adj) for lm_id in self._landmarks]
        self._lm_bwd = [self._freeflow_dijkstra(lm_id, self._rev_adj) for lm_id in self._landmarks]

    def _freeflow_dijkstra(
        self,
        source: int,
        adj_list: list[list[tuple[int, float, float, int]]],
    ) -> list[float]:
        dist = [float("inf")] * self.n_nodes
        dist[source] = 0.0
        pq: list[tuple[float, int]] = [(0.0, source)]
        while pq:
            d, u = heapq.heappop(pq)
            if d > dist[u]:
                continue
            for v, length_m, base_speed_kmh, _ec in adj_list[u]:
                nd = d + ((length_m / 1000.0) / max(10.0, base_speed_kmh)) * 60.0
                if nd < dist[v]:
                    dist[v] = nd
                    heapq.heappush(pq, (nd, v))
        return dist

    def contains(self, lat: float, lng: float, margin_deg: float = 0.008) -> bool:
        return (
            self.bbox["min_lat"] - margin_deg <= lat <= self.bbox["max_lat"] + margin_deg
            and self.bbox["min_lng"] - margin_deg <= lng <= self.bbox["max_lng"] + margin_deg
        )

    def snap_node(self, lat: float, lng: float) -> int:
        c_lat = int(math.floor(lat / 0.005))
        c_lng = int(math.floor(lng / 0.005))
        best_idx = 0
        best_dist2 = float("inf")
        candidates: list[int] = []
        for dl in (-1, 0, 1):
            for dg in (-1, 0, 1):
                candidates.extend(self._grid.get((c_lat + dl, c_lng + dg), ()))
        if not candidates:
            candidates = list(range(self.n_nodes))

        for idx in candidates:
            n_lat, n_lng = self.nodes[idx]
            d2 = (n_lat - lat) ** 2 + (n_lng - lng) ** 2
            if d2 < best_dist2:
                best_dist2 = d2
                best_idx = idx
        return best_idx

    def _haversine_km(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
        a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
        return 2.0 * 6371.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))

    def route(
        self,
        start_lat: float,
        start_lng: float,
        goal_lat: float,
        goal_lng: float,
        traffic_multipliers: dict[str, float] | None = None,
        weather_factor: float = 1.0,
        static_mode: bool = False,
        measure_dijkstra: bool = True,
    ) -> OsmGraphRouteResult | None:
        start_node = self.snap_node(start_lat, start_lng)
        goal_node = self.snap_node(goal_lat, goal_lng)

        if start_node == goal_node:
            km = self._haversine_km(start_lat, start_lng, goal_lat, goal_lng)
            return OsmGraphRouteResult(
                eta_minutes=1.0,
                road_distance_km=round(km, 3),
                astar_nodes_explored=1,
                dijkstra_nodes_explored=1,
                path_node_count=1,
                used_real_osm=True,
            )

        t_mults = traffic_multipliers or {"urban": 1.0, "motorway": 1.0, "remote": 1.0}
        w_mult = 1.0 if static_mode else max(1.0, weather_factor)
        min_alpha = 1.0 if static_mode else min(max(1.0, t_mults.get(e, 1.0)) for e in _ENV_NAMES)
        scale_lb = min_alpha * w_mult
        g_lat, g_lng = self.nodes[goal_node]

        # Admissible lower bound combining Eq. (9) Haversine and ALT triangle inequality
        def heuristic_min(node_idx: int) -> float:
            n_lat, n_lng = self.nodes[node_idx]
            h_hav = (self._haversine_km(n_lat, n_lng, g_lat, g_lng) / _OSM_VMAX_KMH) * 60.0 * scale_lb
            h_alt = 0.0
            for i in range(len(self._landmarks)):
                d1 = self._lm_fwd[i][goal_node] - self._lm_fwd[i][node_idx]
                d2 = self._lm_bwd[i][node_idx] - self._lm_bwd[i][goal_node]
                if d1 > h_alt:
                    h_alt = d1
                if d2 > h_alt:
                    h_alt = d2
            return max(h_hav, h_alt * scale_lb)

        def run_search(use_astar: bool) -> tuple[float, float, int, int] | None:
            g_cost: dict[int, float] = {start_node: 0.0}
            dist_km_acc: dict[int, float] = {start_node: 0.0}
            parent: dict[int, int] = {}
            pq: list[tuple[float, int]] = [
                (heuristic_min(start_node) if use_astar else 0.0, start_node)
            ]
            visited: set[int] = set()

            while pq:
                _f, u = heapq.heappop(pq)
                if u in visited:
                    continue
                visited.add(u)
                if u == goal_node:
                    path_len = 1
                    cur = u
                    while cur in parent:
                        cur = parent[cur]
                        path_len += 1
                    return g_cost[u], dist_km_acc[u], len(visited), path_len

                for v, length_m, base_speed_kmh, env_code in self.adj[u]:
                    if v in visited:
                        continue
                    env_name = _ENV_NAMES[env_code]
                    alpha = 1.0 if static_mode else max(1.0, t_mults.get(env_name, 1.0))
                    seg_km = length_m / 1000.0
                    tau_min = (seg_km / max(10.0, base_speed_kmh)) * 60.0 * alpha * w_mult
                    cand_g = g_cost[u] + tau_min
                    if v not in g_cost or cand_g < g_cost[v]:
                        g_cost[v] = cand_g
                        dist_km_acc[v] = dist_km_acc[u] + seg_km
                        parent[v] = u
                        f_score = cand_g + (heuristic_min(v) if use_astar else 0.0)
                        heapq.heappush(pq, (f_score, v))
            return None

        astar_res = run_search(use_astar=True)
        if astar_res is None:
            return None
        eta_min, road_km, astar_explored, path_count = astar_res

        dijkstra_explored = astar_explored
        if measure_dijkstra:
            dij_res = run_search(use_astar=False)
            if dij_res is not None:
                dijkstra_explored = dij_res[2]

        return OsmGraphRouteResult(
            eta_minutes=round(max(1.0, eta_min), 2),
            road_distance_km=round(road_km, 3),
            astar_nodes_explored=astar_explored,
            dijkstra_nodes_explored=dijkstra_explored,
            path_node_count=path_count,
            used_real_osm=True,
        )


@lru_cache(maxsize=1)
def get_osm_graph() -> OsmDirectedGraph | None:
    if not _GRAPH_PATH.exists():
        return None
    try:
        payload = json.loads(_GRAPH_PATH.read_text(encoding="utf-8"))
        return OsmDirectedGraph(payload)
    except Exception:
        return None
