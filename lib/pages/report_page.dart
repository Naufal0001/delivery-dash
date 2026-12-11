import 'package:flutter/material.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Reports and IoT sensor data export page.
class ReportPage extends StatefulWidget {
  const ReportPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<ReportPage> createState() => _ReportPageState();
}

class _ReportPageState extends State<ReportPage> {
  String _period = '7d';
  ReportSummary _summary = const ReportSummary();
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (!widget.isPreview) {
      _loadReport();
    }
  }

  Future<void> _loadReport() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final fetched = await ApiService.fetchReportSummary(period: _period);
      if (!mounted) return;
      setState(() => _summary = fetched);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _exportReport() async {
    if (widget.isPreview) {
      showAppNotice(
        context,
        'Export data ($_period) belum tersedia pada mode pratinjau.',
      );
      return;
    }
    try {
      final msg = await ApiService.exportReport(period: _period);
      if (!mounted) return;
      showAppNotice(context, msg);
    } on ApiException catch (e) {
      if (!mounted) return;
      showAppNotice(context, e.message);
    }
  }

  String _fmt(double? value, {int decimals = 0}) {
    if (value == null) return '--';
    return decimals == 0 ? value.round().toString() : value.toStringAsFixed(decimals);
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Reports',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          if (!widget.isPreview)
            IconButton(
              tooltip: 'Muat ulang',
              onPressed: _loading ? null : _loadReport,
              icon: const Icon(Icons.refresh),
            ),
        ],
      ),
      body: PageBody(
        children: [
          const PageHeading(
            title: 'Reports',
            subtitle: 'Laporan dan export data sensor IoT.',
          ),
          if (widget.isPreview)
            const InfoBanner(
              text:
                  'Mode pratinjau. Laporan akan terisi otomatis setelah data sesi dan import dari backend tersedia.',
            )
          else if (_error != null)
            InfoBanner(text: _error!),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Filter Periode Laporan',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 12),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: '1d', label: Text('Hari ini')),
                    ButtonSegment(value: '7d', label: Text('7 Hari')),
                    ButtonSegment(value: '30d', label: Text('30 Hari')),
                  ],
                  selected: {_period},
                  onSelectionChanged: (value) {
                    setState(() => _period = value.first);
                    if (!widget.isPreview) {
                      _loadReport();
                    }
                  },
                ),
              ],
            ),
          ),
          Text(
            'Rata-rata Harian Sensor',
            style: TextStyle(
              fontSize: 16,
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
                title: 'Avg Heart rate',
                value: _fmt(_summary.avgHeartRate),
                unit: 'BPM',
                icon: Icons.favorite_outline,
                iconColor: palette.danger,
              ),
              MetricCard(
                title: 'Avg Speed',
                value: _fmt(_summary.avgSpeed, decimals: 1),
                unit: 'km/h',
                icon: Icons.speed,
              ),
              MetricCard(
                title: 'Avg Cadence',
                value: _fmt(_summary.avgCadence),
                unit: 'RPM',
                icon: Icons.sync,
              ),
              MetricCard(
                title: 'Total Calories',
                value: '${_summary.totalCalories.round()}',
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
                Text(
                  'Proporsi Data Live dan Import',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 8),
                StatusLine(
                  label: 'Data Live MQTT',
                  value: '${_summary.livePercentage.round()}%',
                  color: palette.accent,
                ),
                StatusLine(
                  label: 'Data Import CSV/JSON',
                  value: '${_summary.importPercentage.round()}%',
                  color: amber,
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Ringkasan Proses Import',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _summary.importSummaryText ??
                      'Belum ada riwayat proses import data.',
                  style: TextStyle(color: palette.muted, fontSize: 12),
                ),
              ],
            ),
          ),
          PrimaryButton(
            label: 'Export Data Laporan',
            icon: Icons.download_outlined,
            onPressed: _exportReport,
          ),
        ],
      ),
    );
  }
}
