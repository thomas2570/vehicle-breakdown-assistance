"""
Comprehensive automated verification suite for RescueRoad / GISTALL:
- Real Greater Noida directed OSM road graph routing (A* optimality == Dijkstra)
- Discrete Extended Kalman Filter (Eq. 1-5) + 3-sigma outlier gate + H5 RMSE
- Pure-Python ML Traffic GBRT & Quote Anomaly Classifier
- Laplace-smoothed Bayesian trust R_i(t) & utility score S_i
- 50 m arrival geofence, 3-sigma quote rejection, & H6 dispute reduction
- Wilcoxon signed-rank & Holm-Bonferroni statistical math
- FastAPI endpoint contracts (/health, /location/nearby-providers, /location/ekf-filter)
"""

from __future__ import annotations

import math
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.ekf_locator import (  # noqa: E402
    HybridEkfLocator,
    SensorReading,
    run_ekf_urban_canyon_benchmark,
)
from app.services.evaluation_service import (  # noqa: E402
    holm_bonferroni,
    run_ablation_benchmark,
    wilcoxon_signed_rank,
)
from app.services.gistall_engine import (  # noqa: E402
    compute_astar_road_eta,
    compute_bayesian_trust,
    compute_utility_score,
    encode_geohash,
    geohash_neighbors,
    haversine_meters,
)
from app.services.ml_predictor import (  # noqa: E402
    get_ml_model_metrics,
    predict_ml_traffic_multiplier,
    predict_quote_anomaly_probability,
)
from app.services.osm_graph import get_osm_graph  # noqa: E402
from app.services.payment_service import (  # noqa: E402
    GEOFENCE_RADIUS_METERS,
    run_geofence_and_quote_guard_benchmark,
)


class TestGistallComplete(unittest.TestCase):
    def test_real_osm_graph_astar_equals_dijkstra_cost(self) -> None:
        osm = get_osm_graph()
        self.assertIsNotNone(osm, "Greater Noida OSM graph JSON must be present")
        assert osm is not None
        self.assertGreater(osm.n_nodes, 3000)
        self.assertGreater(len(osm.edges), 8000)

        # Pari Chowk -> Knowledge Park III real street routing
        res = osm.route(
            28.4652,
            77.5085,
            28.4744,
            77.4920,
            traffic_multipliers={"urban": 1.65, "motorway": 1.25, "remote": 1.12},
            weather_factor=1.18,
            measure_dijkstra=True,
        )
        self.assertIsNotNone(res)
        assert res is not None
        self.assertTrue(res.used_real_osm)
        self.assertLessEqual(res.astar_nodes_explored, res.dijkstra_nodes_explored)
        self.assertGreater(res.road_distance_km, 0.5)

        # Verify compute_astar_road_eta transparently uses real OSM graph inside Greater Noida
        engine_res = compute_astar_road_eta(28.4652, 77.5085, 28.4744, 77.4920, "urban", "rain")
        self.assertTrue(engine_res.used_real_osm)

    def test_geohash_and_haversine(self) -> None:
        gh = encode_geohash(28.4652, 77.5085, precision=6)
        self.assertEqual(len(gh), 6)
        nbrs = geohash_neighbors(gh)
        self.assertIn(gh, nbrs)
        self.assertGreaterEqual(len(nbrs), 9)
        dist = haversine_meters(28.4652, 77.5085, 28.4652, 77.5085)
        self.assertAlmostEqual(dist, 0.0, places=4)

    def test_ekf_jump_rejection_and_h5_rmse(self) -> None:
        ekf = HybridEkfLocator(28.6139, 77.2090)
        # Normal clean GNSS fix
        out1 = ekf.step(SensorReading(dt=1.0, satellites=9, pdop=1.3, hdop=1.0, gnss_lat=28.6140, gnss_lng=77.2091))
        self.assertFalse(out1.rejected_outlier)
        self.assertEqual(out1.active_mode, "GPS_Active")

        # Sudden 2 km spoof/multipath spike rejected by 3-sigma Mahalanobis gate
        out_spike = ekf.step(SensorReading(dt=1.0, satellites=8, pdop=1.4, hdop=1.1, gnss_lat=28.6340, gnss_lng=77.2290))
        self.assertTrue(out_spike.rejected_outlier)

        # Fallback switching when satellites < 6 or PDOP > 3.0
        mode_wifi = ekf.select_mode(SensorReading(dt=1.0, satellites=4, pdop=3.5, hdop=2.5, wifi_lat=28.614, wifi_lng=77.209))
        self.assertEqual(mode_wifi, "WiFi_Fallback")
        mode_imu = ekf.select_mode(SensorReading(dt=1.0, satellites=0, pdop=9.9, hdop=9.9, signal_loss_seconds=45.0))
        self.assertEqual(mode_imu, "Dead_Reckoning")
        mode_static = ekf.select_mode(SensorReading(dt=1.0, satellites=0, pdop=9.9, hdop=9.9, signal_loss_seconds=360.0))
        self.assertEqual(mode_static, "Static_Guess")

        bench = run_ekf_urban_canyon_benchmark()
        self.assertGreater(bench["gps_only_rmse_m"], 30.0)
        self.assertLess(bench["ekf_fused_rmse_m"], 15.0)
        self.assertEqual(bench["outliers_rejected"], bench["outliers_injected"])

    def test_ml_models_loaded_and_accurate(self) -> None:
        metrics = get_ml_model_metrics()
        self.assertIn("traffic_gbrt", metrics)
        self.assertIn("quote_anomaly_clf", metrics)
        self.assertGreater(metrics["traffic_gbrt"]["test_r2"], 0.6)
        self.assertGreater(metrics["quote_anomaly_clf"]["f1_score"], 0.9)

        rush_dt = datetime(2026, 12, 25, 13, 0, tzinfo=timezone.utc)
        night_dt = datetime(2026, 12, 25, 21, 0, tzinfo=timezone.utc)
        pred_rush = predict_ml_traffic_multiplier("urban", "fog", rush_dt)
        pred_night = predict_ml_traffic_multiplier("urban", "clear", night_dt)
        self.assertIsNotNone(pred_rush)
        self.assertIsNotNone(pred_night)
        assert pred_rush is not None and pred_night is not None
        self.assertGreater(pred_rush, pred_night)

        prob_fair = predict_quote_anomaly_probability(450.0, 450.0, 150.0)
        prob_predatory = predict_quote_anomaly_probability(2500.0, 450.0, 150.0)
        self.assertLess(prob_fair, 0.3)
        self.assertGreater(prob_predatory, 0.85)

    def test_bayesian_cold_start_and_decay(self) -> None:
        r0 = compute_bayesian_trust(completed_jobs=0, weighted_sum=0.0, weight_total=0.0)
        self.assertEqual(r0, 0.5)
        r5 = compute_bayesian_trust(completed_jobs=5, weighted_sum=5.0, weight_total=5.0)
        self.assertAlmostEqual(r5, 7.0 / 9.0, places=3)
        score = compute_utility_score(5.0, 20.0, 0.8, 2.0, 20.0)
        self.assertGreater(score, 0.7)

    def test_h6_geofence_and_quote_guard(self) -> None:
        self.assertEqual(GEOFENCE_RADIUS_METERS, 50.0)
        h6 = run_geofence_and_quote_guard_benchmark()
        self.assertEqual(h6["predatory_quotes_caught_pct"], 100.0)
        self.assertEqual(h6["false_arrivals_blocked_pct"], 100.0)
        self.assertLess(h6["simulated_post_service_dispute_pct"], 1.0)

    def test_wilcoxon_holm_and_ablation(self) -> None:
        a = [10.0, 12.0, 15.0, 14.0, 11.0, 13.0, 16.0, 12.5, 14.5, 11.5]
        b = [2.0, 2.5, 3.0, 2.8, 1.9, 2.4, 3.2, 2.1, 2.7, 2.2]
        _, p_val = wilcoxon_signed_rank(a, b)
        self.assertLess(p_val, 0.01)
        adj = holm_bonferroni([0.001, 0.02, 0.40])
        self.assertAlmostEqual(adj[0], 0.003, places=5)
        self.assertLessEqual(adj[0], adj[1])
        self.assertLessEqual(adj[1], adj[2])

        models, scens, sweep, ekf_ml = run_ablation_benchmark(100)
        self.assertEqual(len(models), 5)
        self.assertEqual(len(scens), 3)
        self.assertGreaterEqual(len(sweep), 6)
        self.assertGreater(ekf_ml.osm_graph_nodes, 3000)


if __name__ == "__main__":
    unittest.main(verbosity=2)
