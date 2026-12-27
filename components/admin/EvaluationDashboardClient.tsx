'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { AdminEvaluationResponse, PrivacyCleanupResponse } from '@/lib/api/types'
import {
  Activity,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  Zap,
} from 'lucide-react'

export function EvaluationDashboardClient({
  initialData,
}: {
  initialData: AdminEvaluationResponse
}) {
  const [data, setData] = useState<AdminEvaluationResponse>(initialData)
  const [sampleSize, setSampleSize] = useState<number>(initialData.benchmark_sample_size || 250)
  const [benchmarking, setBenchmarking] = useState(false)
  const [cleaning, setCleaning] = useState(false)

  const modelD = data.ablation_models.find((m) => m.model_key === 'D') ?? data.ablation_models[data.ablation_models.length - 1]

  const runLiveBenchmark = async (nextSampleSize: number) => {
    setSampleSize(nextSampleSize)
    setBenchmarking(true)
    try {
      const res = await fetch(
        `/api/backend/api/v1/admin/evaluation?sample_size=${nextSampleSize}`,
        { cache: 'no-store' },
      )
      if (!res.ok) {
        toast.error('Failed to run evaluation benchmark.')
        return
      }
      const next = (await res.json()) as AdminEvaluationResponse
      setData(next)
      toast.success(`Live benchmark complete across ${nextSampleSize} synthetic mechanics!`)
    } catch {
      toast.error('Network error running benchmark.')
    } finally {
      setBenchmarking(false)
    }
  }

  const runDpdpCleanup = async () => {
    setCleaning(true)
    try {
      const res = await fetch('/api/backend/api/v1/admin/dpdp-cleanup', {
        method: 'POST',
      })
      if (!res.ok) {
        toast.error('Could not execute DPDP privacy cleanup.')
        return
      }
      const result = (await res.json()) as PrivacyCleanupResponse
      toast.success(
        result.cleaned_count > 0
          ? `Anonymized ${result.cleaned_count} closed request(s) older than 30 days.`
          : 'All closed requests under 30 days are clean — 0 records older than 30 days needed scrubbing.',
      )
      await runLiveBenchmark(sampleSize)
    } catch {
      toast.error('Network error executing DPDP cleanup.')
    } finally {
      setCleaning(false)
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            System Evaluation &amp; DPDP Compliance
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Live GISTALL Model A/B/C/D routing benchmarks, hypothesis checks (H1–H6), and India DPDP Act 2023 data retention controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[100, 250, 500].map((n) => (
            <Button
              key={n}
              type="button"
              size="sm"
              variant={sampleSize === n ? 'default' : 'outline'}
              disabled={benchmarking}
              onClick={() => runLiveBenchmark(n)}
            >
              N = {n}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            disabled={benchmarking}
            onClick={() => runLiveBenchmark(sampleSize)}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${benchmarking ? 'animate-spin' : ''}`} />
            {benchmarking ? 'Benchmarking...' : 'Re-run Live Benchmark'}
          </Button>
        </div>
      </div>

      {/* Live Key Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Dispatch Latency (p95)</CardTitle>
            <Zap className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.telemetry.live_p95_latency_ms != null
                ? `${data.telemetry.live_p95_latency_ms} ms`
                : `${modelD.p95_dispatch_ms} ms`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Target p95 &le; 300 ms • Bench D = {modelD.p95_dispatch_ms} ms
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">A* Node Reduction</CardTitle>
            <Cpu className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {modelD.node_reduction_pct}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {modelD.astar_nodes} A* nodes vs {modelD.dijkstra_nodes} Dijkstra nodes
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Offline Dead-Zone Syncs</CardTitle>
            <WifiOff className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {data.telemetry.offline_synced_count}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Outbox SHA-256 syncs • {modelD.offline_continuity_pct}% continuity
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Escrow Dispute Rate</CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data.telemetry.dispute_rate_pct}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              {data.telemetry.geofence_verified_count} 50 m geofence verified arrivals
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Ablation Table: Models A / B / C / D */}
      <Card>
        <CardHeader>
          <CardTitle>
            Ablation Study — Models A, B, C &amp; D (N = {data.benchmark_sample_size} candidates)
          </CardTitle>
          <CardDescription>
            Live measured execution times, Dijkstra vs admissible A* explored nodes, ETA error (MAE), and cold-start fairness scores.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-[11px] text-muted-foreground sm:hidden mb-2">
            Swipe sideways to view all columns →
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Variant</TableHead>
                <TableHead>Avg / p95 (ms)</TableHead>
                <TableHead>A* / Dijkstra Nodes</TableHead>
                <TableHead>Node Reduction</TableHead>
                <TableHead>ETA-MAE</TableHead>
                <TableHead>Offline Continuity</TableHead>
                <TableHead>Cold-Start R₀</TableHead>
                <TableHead>Holm p vs D</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.ablation_models.map((m) => (
                <TableRow
                  key={m.model_key}
                  className={
                    m.model_key === 'D'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/20 font-medium'
                      : undefined
                  }
                >
                  <TableCell>
                    <div className="font-semibold text-sm">{m.model_name}</div>
                    <div className="text-xs text-muted-foreground">{m.description}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.avg_dispatch_ms} / {m.p95_dispatch_ms} ms
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.astar_nodes} / {m.dijkstra_nodes}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        m.node_reduction_pct >= 55
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {m.node_reduction_pct}%
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{m.eta_mae_min} min</TableCell>
                  <TableCell className="font-mono text-xs">{m.offline_continuity_pct}%</TableCell>
                  <TableCell className="font-mono text-xs">{m.cold_start_score.toFixed(3)}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.holm_p_vs_d != null ? m.holm_p_vs_d : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Real OSM Graph, EKF Sensor Fusion, ML Models & Sensitivity Sweep */}
      {data.ekf_ml_telemetry && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6 min-w-0">
            <CardHeader>
              <CardTitle>Real OSM Graph, EKF H5 &amp; Trained ML Telemetry</CardTitle>
              <CardDescription>
                Live Greater Noida OSM street routing, urban-canyon EKF localization, and pure-Python ML metrics.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">OSM Directed Street Graph</div>
                <div className="font-bold mt-1">
                  {data.ekf_ml_telemetry.osm_graph_nodes.toLocaleString()} nodes /{' '}
                  {data.ekf_ml_telemetry.osm_graph_edges.toLocaleString()} edges
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">EKF H5 Urban Canyon RMSE</div>
                <div className="font-bold text-emerald-600 mt-1">
                  {data.ekf_ml_telemetry.ekf_fused_rmse_m} m vs {data.ekf_ml_telemetry.gps_only_rmse_m} m GPS
                </div>
                <div className="text-xs text-muted-foreground">
                  {data.ekf_ml_telemetry.outliers_rejected}/{data.ekf_ml_telemetry.outliers_injected} jumps blocked
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">GBRT ML Traffic Predictor</div>
                <div className="font-bold mt-1">
                  MAE {data.ekf_ml_telemetry.ml_traffic_mae ?? '—'} • R² {data.ekf_ml_telemetry.ml_traffic_r2 ?? '—'}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Quote Anomaly ML + 50 m Lock</div>
                <div className="font-bold mt-1">
                  F1 {data.ekf_ml_telemetry.ml_quote_f1 ?? '—'} • {data.ekf_ml_telemetry.h6_predatory_caught_pct}% caught
                </div>
              </div>
            </CardContent>
          </Card>

          {data.sensitivity_sweep && data.sensitivity_sweep.length > 0 && (
            <Card className="lg:col-span-6 min-w-0">
              <CardHeader>
                <CardTitle>Reputation Weight Sensitivity (wᵣ ∈ [0, 1])</CardTitle>
                <CardDescription>
                  Trade-off between predicted ETA delay and mechanic reliability across trust weights.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>wᵣ</TableHead>
                      <TableHead>Expected Completion</TableHead>
                      <TableHead>ETA Penalty</TableHead>
                      <TableHead>Cold-Start R₀</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.sensitivity_sweep.map((pt) => (
                      <TableRow
                        key={pt.wr}
                        className={pt.wr === 0.35 ? 'bg-blue-50/70 dark:bg-blue-950/20 font-medium' : undefined}
                      >
                        <TableCell className="font-mono text-xs">{pt.wr.toFixed(2)}</TableCell>
                        <TableCell className="font-mono text-xs">{pt.expected_completion_pct}%</TableCell>
                        <TableCell className="font-mono text-xs">+{pt.avg_eta_penalty_min} min</TableCell>
                        <TableCell className="font-mono text-xs">{pt.cold_start_fairness.toFixed(3)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Scenario Routing Table + Hypotheses */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6 min-w-0">
          <CardHeader>
            <CardTitle>Road &amp; Weather Scenario Comparison</CardTitle>
            <CardDescription>
              Naive Haversine ETA vs Static A* vs Time &amp; Weather Aware GISTALL ETA across Table V environments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Scenario</TableHead>
                  <TableHead>Haversine</TableHead>
                  <TableHead>Static A*</TableHead>
                  <TableHead>GISTALL</TableHead>
                  <TableHead>Node Cut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.scenario_comparisons.map((s) => (
                  <TableRow key={s.scenario}>
                    <TableCell>
                      <div className="font-medium text-sm">{s.scenario}</div>
                      <div className="text-xs text-muted-foreground capitalize">
                        {s.environment} • {s.weather}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{s.haversine_eta_min} min</TableCell>
                    <TableCell className="font-mono text-xs">{s.static_astar_eta_min} min</TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-emerald-700">
                      {s.gistall_eta_min} min
                    </TableCell>
                    <TableCell className="font-mono text-xs">{s.node_reduction_pct}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6 min-w-0">
          <CardHeader>
            <CardTitle>Hypotheses Scorecard (H1–H6)</CardTitle>
            <CardDescription>
              Live verification against paper Section VIII acceptance thresholds.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.hypotheses.map((h) => (
              <div
                key={h.code}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 rounded-lg border p-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0 break-words">
                  <div className="font-semibold text-sm">
                    {h.code}: {h.title}
                  </div>
                  <div className="text-muted-foreground">Target: {h.target}</div>
                  <div className="font-medium text-foreground">Observed: {h.observed}</div>
                </div>
                <span className="inline-flex self-start items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 font-semibold shrink-0">
                  <CheckCircle2 className="h-3 w-3" />
                  {h.status}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* DPDP Act 2023 Compliance Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              DPDP Act 2023 — 30-Day Route Privacy &amp; Anonymization
            </CardTitle>
            <CardDescription>
              Closed requests older than {data.privacy.retention_days} days have personal breakdown descriptions cleared and GPS coordinates coarsened to city-grid precision while keeping aggregate analytics intact.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={cleaning}
            onClick={runDpdpCleanup}
            className="w-full sm:w-auto shrink-0"
          >
            <ShieldAlert className="h-4 w-4 mr-1.5" />
            {cleaning ? 'Anonymizing...' : 'Run 30-Day Privacy Cleanup'}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Eligible Closed (&gt; 30 days)</div>
              <div className="text-xl font-bold mt-1">{data.privacy.eligible_for_cleanup}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Already Anonymized</div>
              <div className="text-xl font-bold mt-1">{data.privacy.already_anonymized}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Last Anonymization Run</div>
              <div className="text-sm font-semibold mt-1">
                {data.privacy.last_anonymized_at
                  ? new Date(data.privacy.last_anonymized_at).toLocaleString()
                  : 'None recorded yet'}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
