import 'package:flutter/material.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Main overview page showing cycling metrics, active workout controls, and recent sessions.
class DashboardPage extends StatefulWidget {
  const DashboardPage({
    super.key,
    required this.user,
    required this.sessionActive,
    required this.elapsed,
    required this.onToggleWorkout,
    this.isBusy = false,
  });

  final AuthUser user;
  final bool sessionActive;
  final Duration elapsed;
  final VoidCallback onToggleWorkout;
  final bool isBusy;

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  SensorSnapshot? _sensors;
  List<ActivitySession> _recentSessions = const [];
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (!widget.user.isPreview) {
      _loadDashboard();
    }
  }

  Future<void> _loadDashboard() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ApiService.fetchLatestSensors(),
        ApiService.fetchSessions(period: '7d'),
      ]);
      if (!mounted) return;
      setState(() {
        _sensors = results[0] as SensorSnapshot;
        _recentSessions = (results[1] as List<ActivitySession>).take(3).toList();
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  String get _elapsedLabel {
    final hours = widget.elapsed.inHours.toString().padLeft(2, '0');
    final minutes = widget.elapsed.inMinutes.remainder(60).toString().padLeft(2, '0');
    final seconds = widget.elapsed.inSeconds.remainder(60).toString().padLeft(2, '0');
    return '$hours:$minutes:$seconds';
  }

  String _formatMetric(double? value, {String fallback = '--', int decimals = 0}) {
    if (value == null) return fallback;
    return decimals == 0 ? value.round().toString() : value.toStringAsFixed(decimals);
  }

  @override
  Widget build(BuildContext context) {
    final weightValue = _sensors?.weightKg ?? widget.user.weightKg;

    return PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Expanded(
              child: PageHeading(
                title: 'Dashboard',
                subtitle: 'Your cycling activity, all in one place.',
              ),
            ),
            if (!widget.user.isPreview)
              IconButton(
                tooltip: 'Muat ulang data',
                onPressed: _loading ? null : _loadDashboard,
                icon: _loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: olive),
                      )
                    : const Icon(Icons.refresh, color: olive),
              ),
          ],
        ),
        if (_error != null) InfoBanner(text: _error!),
        const Text(
          'Activity Statistics',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            color: ink,
          ),
        ),
        GridView.count(
          crossAxisCount: 2,
          childAspectRatio: 1.7,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          children: [
            MetricCard(
              title: 'Weight',
              value: _formatMetric(weightValue, decimals: 1),
              unit: 'kg',
              icon: Icons.fitness_center_outlined,
            ),
            MetricCard(
              title: 'Speed',
              value: _formatMetric(_sensors?.speed, decimals: 1),
              unit: 'km/h',
              icon: Icons.speed,
            ),
            MetricCard(
              title: 'Heart rate',
              value: _formatMetric(_sensors?.heartRate),
              unit: 'BPM',
              icon: Icons.favorite_outline,
              iconColor: softRed,
            ),
            MetricCard(
              title: 'Calories',
              value: _formatMetric(_sensors?.calories, fallback: '0'),
              unit: 'kcal',
              icon: Icons.local_fire_department_outlined,
              iconColor: amber,
            ),
          ],
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Workout session',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: ink,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Mulai sesi untuk memantau aktivitas secara langsung.',
                style: TextStyle(color: muted, fontSize: 12),
              ),
              const SizedBox(height: 14),
              Center(
                child: Text(
                  _elapsedLabel,
                  style: const TextStyle(
                    fontSize: 36,
                    fontWeight: FontWeight.w900,
                    color: olive,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ),
              Center(
                child: Text(
                  widget.sessionActive ? 'SESSION ACTIVE' : 'READY TO RIDE',
                  style: const TextStyle(
                    color: olive,
                    fontWeight: FontWeight.w800,
                    fontSize: 10,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              PrimaryButton(
                label: widget.isBusy
                    ? 'Memproses...'
                    : (widget.sessionActive ? 'Akhiri sesi' : 'Mulai workout'),
                onPressed: widget.isBusy ? null : widget.onToggleWorkout,
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Recent activity',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: ink,
                ),
              ),
              const SizedBox(height: 6),
              if (_recentSessions.isEmpty)
                const Text(
                  'Belum ada aktivitas yang ditampilkan.',
                  style: TextStyle(color: muted, fontSize: 12),
                )
              else
                ..._recentSessions.map(
                  (s) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: StatusLine(
                      label: s.startedAt.isEmpty ? 'Sesi #${s.id}' : s.startedAt,
                      value: '${s.calories.round()} kcal',
                      color: olive,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
