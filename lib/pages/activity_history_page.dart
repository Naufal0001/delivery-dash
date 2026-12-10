import 'package:flutter/material.dart';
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
    final totalCalories = _sessions.fold<double>(
      0,
      (sum, item) => sum + item.calories,
    );

    return PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Expanded(
              child: PageHeading(
                title: 'Activity History',
                subtitle: 'Riwayat sesi bersepeda Anda.',
              ),
            ),
            if (!widget.isPreview)
              IconButton(
                tooltip: 'Muat ulang riwayat',
                onPressed: _loading ? null : _loadSessions,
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
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'all', label: Text('Semua')),
            ButtonSegment(value: '7d', label: Text('7 Hari')),
            ButtonSegment(value: '30d', label: Text('30 Hari')),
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
              title: 'Total Sesi',
              value: '${_sessions.length}',
              unit: 'sesi',
              icon: Icons.directions_bike_outlined,
            ),
            MetricCard(
              title: 'Total Kalori',
              value: '${totalCalories.round()}',
              unit: 'kcal',
              icon: Icons.local_fire_department_outlined,
              iconColor: amber,
            ),
          ],
        ),
        if (_sessions.isEmpty)
          const Panel(
            child: Column(
              children: [
                Icon(Icons.directions_bike_outlined, size: 42, color: muted),
                SizedBox(height: 10),
                Text(
                  'No completed sessions',
                  style: TextStyle(
                    color: ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                SizedBox(height: 4),
                Text(
                  'Mulai workout dari Dashboard untuk mencatat sesi baru.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: muted, fontSize: 12),
                ),
              ],
            ),
          )
        else
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Daftar Sesi Selesai',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: ink,
                  ),
                ),
                const SizedBox(height: 8),
                ..._sessions.map(
                  (s) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: StatusLine(
                      label: s.startedAt.isEmpty ? 'Sesi #${s.id}' : s.startedAt,
                      value:
                          '${(s.durationSeconds / 60).round()} mnt • ${s.calories.round()} kcal',
                      color: olive,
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
            subtitle: 'Hitung estimasi kalori berdasarkan durasi dan profil',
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
