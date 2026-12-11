import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/pages/calorie_calculator_page.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Displays the user's completed cycling sessions and activity summary.
class ActivityHistoryPage extends StatefulWidget {
  const ActivityHistoryPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<ActivityHistoryPage> createState() => _ActivityHistoryPageState();
}

class _ActivityHistoryPageState extends State<ActivityHistoryPage> {
  String _period = 'all';
  bool _loading = false;
  String? _error;
  List<ActivitySession> _sessions = const [];

  @override
  void initState() {
    super.initState();
    if (!widget.isPreview) {
      _loadSessions();
    }
  }

  Future<void> _loadSessions() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final items = await ApiService.fetchSessions(period: _period);
      if (!mounted) return;
      setState(() => _sessions = items);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final totalCalories = _sessions.fold<double>(
      0,
      (sum, item) => sum + item.calories,
    );

    return PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: PageHeading(
                title: s.tr('Activity History', 'Activity History'),
                subtitle: s.tr(
                  'Riwayat sesi bersepeda Anda.',
                  'Your cycling session history.',
                ),
              ),
            ),
            if (!widget.isPreview)
              IconButton(
                tooltip: s.tr('Muat ulang riwayat', 'Refresh history'),
                onPressed: _loading ? null : _loadSessions,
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
        SegmentedButton<String>(
          segments: [
            ButtonSegment(value: 'all', label: Text(s.tr('Semua', 'All'))),
            ButtonSegment(value: '7d', label: Text(s.tr('7 Hari', '7 Days'))),
            ButtonSegment(value: '30d', label: Text(s.tr('30 Hari', '30 Days'))),
          ],
          selected: {_period},
          onSelectionChanged: (value) {
            setState(() => _period = value.first);
            if (!widget.isPreview) {
              _loadSessions();
            }
          },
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
              title: s.tr('Total Sesi', 'Total Sessions'),
              value: '${_sessions.length}',
              unit: s.tr('sesi', 'sessions'),
              icon: Icons.directions_bike_outlined,
            ),
            MetricCard(
              title: s.tr('Total Kalori', 'Total Calories'),
              value: '${totalCalories.round()}',
              unit: 'kcal',
              icon: Icons.local_fire_department_outlined,
              iconColor: amber,
            ),
          ],
        ),
        if (_sessions.isEmpty)
          Panel(
            child: Column(
              children: [
                Icon(
                  Icons.directions_bike_outlined,
                  size: 42,
                  color: palette.muted,
                ),
                const SizedBox(height: 10),
                Text(
                  'No completed sessions',
                  style: TextStyle(
                    color: palette.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  s.tr(
                    'Mulai workout dari Dashboard untuk mencatat sesi baru.',
                    'Start a workout from Dashboard to record a new session.',
                  ),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: palette.muted, fontSize: 12),
                ),
              ],
            ),
          )
        else
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.tr('Daftar Sesi Selesai', 'Completed Sessions'),
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 8),
                ..._sessions.map(
                  (item) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: StatusLine(
                      label: item.startedAt.isEmpty
                          ? '${s.tr('Sesi', 'Session')} #${item.id}'
                          : item.startedAt,
                      value:
                          '${(item.durationSeconds / 60).round()} ${s.tr('mnt', 'min')} • ${item.calories.round()} kcal',
                      color: palette.accent,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Panel(
          child: MenuRow(
            icon: Icons.calculate_outlined,
            title: 'Calorie Calculator',
            subtitle: s.tr(
              'Hitung estimasi kalori berdasarkan durasi dan profil',
              'Estimate calories based on ride duration and profile',
            ),
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const CalorieCalculatorPage(),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
