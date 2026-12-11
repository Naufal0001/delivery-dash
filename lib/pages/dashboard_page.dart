import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/trend_chart.dart';

/// Main overview page showing cycling metrics, heart rate & calorie charts, and workout controls.
class DashboardPage extends StatefulWidget {
  const DashboardPage({
    super.key,
    required this.user,
    required this.sessionActive,
    required this.elapsed,
    required this.onToggleWorkout,
    this.isBusy = false,
    this.sessionStatusMessage,
    this.completedSessionsCount = 0,
  });

  final AuthUser user;
  final bool sessionActive;
  final Duration elapsed;
  final VoidCallback onToggleWorkout;
  final bool isBusy;
  final String? sessionStatusMessage;
  final int completedSessionsCount;

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  SensorSnapshot? _sensors;
  List<ActivitySession> _recentSessions = const [];
  final List<double> _liveHeartRatePoints = [];
  final List<double> _liveCaloriePoints = [];
  bool _loading = false;
  String? _error;

  static const List<double> _previewHeartRateSample = [
    78,
    92,
    108,
    124,
    132,
    126,
    138,
  ];
  static const List<double> _previewCalorieSample = [
    0,
    24,
    58,
    96,
    142,
    190,
    235,
  ];

  @override
  void initState() {
    super.initState();
    if (!widget.user.isPreview) {
      _loadDashboard();
    }
  }

  @override
  void didUpdateWidget(covariant DashboardPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.user.isPreview &&
        widget.completedSessionsCount != oldWidget.completedSessionsCount) {
      _loadDashboard();
    }
    if (widget.sessionActive && widget.elapsed != oldWidget.elapsed) {
      // Track gentle live points in preview mode while session timer ticks
      if (widget.user.isPreview && widget.elapsed.inSeconds % 3 == 0) {
        final sec = widget.elapsed.inSeconds;
        final hr = 95.0 + ((sec * 7) % 35);
        final kcal = (sec * 0.18).clamp(0, 999).toDouble();
        _liveHeartRatePoints.add(hr);
        _liveCaloriePoints.add(kcal);
        if (_liveHeartRatePoints.length > 12) _liveHeartRatePoints.removeAt(0);
        if (_liveCaloriePoints.length > 12) _liveCaloriePoints.removeAt(0);
      }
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
      final snap = results[0] as SensorSnapshot;
      final sessions = results[1] as List<ActivitySession>;
      setState(() {
        _sensors = snap;
        _recentSessions = sessions.take(3).toList();
        if (snap.heartRate != null) {
          _liveHeartRatePoints.add(snap.heartRate!);
          if (_liveHeartRatePoints.length > 12) _liveHeartRatePoints.removeAt(0);
        }
        if (snap.calories != null) {
          _liveCaloriePoints.add(snap.calories!);
          if (_liveCaloriePoints.length > 12) _liveCaloriePoints.removeAt(0);
        }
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

  List<double> _resolveHeartRateSeries() {
    if (_liveHeartRatePoints.isNotEmpty) return _liveHeartRatePoints;
    final fromSessions = _recentSessions
        .map((s) => s.avgHeartRate)
        .whereType<double>()
        .toList();
    if (fromSessions.isNotEmpty) return fromSessions;
    return widget.user.isPreview ? _previewHeartRateSample : const [];
  }

  List<double> _resolveCalorieSeries() {
    if (_liveCaloriePoints.isNotEmpty) return _liveCaloriePoints;
    final fromSessions = _recentSessions
        .map((s) => s.calories)
        .where((c) => c > 0)
        .toList();
    if (fromSessions.isNotEmpty) return fromSessions;
    return widget.user.isPreview ? _previewCalorieSample : const [];
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final weightValue = _sensors?.weightKg ?? widget.user.weightKg;
    final hrSeries = _resolveHeartRateSeries();
    final calSeries = _resolveCalorieSeries();

    return PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: PageHeading(
                title: s.dashboardTitle,
                subtitle: s.dashboardSubtitle,
              ),
            ),
            if (!widget.user.isPreview)
              IconButton(
                tooltip: s.tr('Muat ulang data', 'Refresh data'),
                onPressed: _loading ? null : _loadDashboard,
                icon: _loading
                    ? SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: palette.accent,
                        ),
                      )
                    : Icon(Icons.refresh, color: palette.accent),
              ),
          ],
        ),
        if (_error != null) InfoBanner(text: _error!),
        Text(
          s.activityStats,
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            color: palette.ink,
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
              title: s.weight,
              value: _formatMetric(weightValue, decimals: 1),
              unit: 'kg',
              icon: Icons.fitness_center_outlined,
            ),
            MetricCard(
              title: s.speed,
              value: _formatMetric(_sensors?.speed, decimals: 1),
              unit: 'km/h',
              icon: Icons.speed,
            ),
            MetricCard(
              title: s.heartRate,
              value: _formatMetric(_sensors?.heartRate),
              unit: 'BPM',
              icon: Icons.favorite_outline,
              iconColor: palette.danger,
            ),
            MetricCard(
              title: s.calories,
              value: _formatMetric(_sensors?.calories, fallback: '0'),
              unit: 'kcal',
              icon: Icons.local_fire_department_outlined,
              iconColor: amber,
            ),
          ],
        ),
        TrendChartPanel(
          title: s.heartRateChartTitle,
          subtitle: s.tr(
            'Tren detak jantung selama sesi bersepeda',
            'Heart rate trend across your ride',
          ),
          values: hrSeries,
          unit: 'BPM',
          lineColor: palette.danger,
          icon: Icons.favorite_rounded,
          badgeText: widget.user.isPreview && _liveHeartRatePoints.isEmpty
              ? s.tr('Sampel', 'Sample')
              : null,
        ),
        TrendChartPanel(
          title: s.caloriesChartTitle,
          subtitle: s.tr(
            'Akumulasi pembakaran kalori (kcal)',
            'Calories burned progression (kcal)',
          ),
          values: calSeries,
          unit: 'kcal',
          lineColor: amber,
          icon: Icons.local_fire_department_rounded,
          badgeText: widget.user.isPreview && _liveCaloriePoints.isEmpty
              ? s.tr('Sampel', 'Sample')
              : null,
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.workoutSession,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                s.workoutSubtitle,
                style: TextStyle(color: palette.muted, fontSize: 12),
              ),
              const SizedBox(height: 14),
              Center(
                child: Text(
                  _elapsedLabel,
                  style: TextStyle(
                    fontSize: 36,
                    fontWeight: FontWeight.w900,
                    color: palette.accent,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ),
              Center(
                child: Text(
                  widget.sessionActive ? s.sessionActive : s.readyToRide,
                  style: TextStyle(
                    color: palette.accent,
                    fontWeight: FontWeight.w800,
                    fontSize: 10,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
              if (widget.sessionStatusMessage != null) ...[
                const SizedBox(height: 10),
                InfoBanner(text: widget.sessionStatusMessage!),
              ],
              const SizedBox(height: 12),
              PrimaryButton(
                key: const Key('workout_session_button'),
                label: widget.isBusy
                    ? s.processing
                    : (widget.sessionActive ? s.endSession : s.startWorkout),
                onPressed: widget.isBusy ? null : widget.onToggleWorkout,
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.recentActivity,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 6),
              if (_recentSessions.isEmpty)
                Text(
                  s.noActivityYet,
                  style: TextStyle(color: palette.muted, fontSize: 12),
                )
              else
                ..._recentSessions.map(
                  (session) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: StatusLine(
                      label: session.startedAt.isEmpty
                          ? '${s.tr('Sesi', 'Session')} #${session.id}'
                          : session.startedAt,
                      value: '${session.calories.round()} kcal',
                      color: palette.accent,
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
