import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/trend_chart.dart';

/// Displays IoT sensor monitoring separated into dedicated per-sensor tabs.
class SensorMonitorPage extends StatefulWidget {
  const SensorMonitorPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<SensorMonitorPage> createState() => _SensorMonitorPageState();
}

class _SensorMonitorPageState extends State<SensorMonitorPage> {
  SensorSnapshot? _snapshot;
  final List<double> _hrHistory = [];
  final List<double> _cadenceHistory = [];
  final List<double> _speedHistory = [];
  final List<double> _weightHistory = [];
  bool _loading = false;
  String? _error;
  Timer? _poller;

  @override
  void initState() {
    super.initState();
    if (!widget.isPreview) {
      _loadSensors();
      _poller = Timer.periodic(
        const Duration(seconds: 5),
        (_) => _loadSensors(silent: true),
      );
    }
  }

  @override
  void dispose() {
    _poller?.cancel();
    super.dispose();
  }

  void _pushPoint(List<double> list, double? val) {
    if (val == null) return;
    list.add(val);
    if (list.length > 15) {
      list.removeAt(0);
    }
  }

  Future<void> _loadSensors({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final data = await ApiService.fetchLatestSensors();
      if (!mounted) return;
      setState(() {
        _snapshot = data;
        _error = null;
        _pushPoint(_hrHistory, data.heartRate);
        _pushPoint(_cadenceHistory, data.cadence);
        _pushPoint(_speedHistory, data.speed);
        _pushPoint(_weightHistory, data.weightKg);
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (!silent) {
        setState(() => _error = e.message);
      }
    } finally {
      if (mounted && !silent) {
        setState(() => _loading = false);
      }
    }
  }

  String _fmt(double? val, {int decimals = 0}) {
    if (val == null) return '--';
    return decimals == 0 ? val.round().toString() : val.toStringAsFixed(decimals);
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);

    return DefaultTabController(
      length: 5,
      child: SafeArea(
        top: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: PageHeading(
                      title: s.tr('Sensor Monitor', 'Sensor Monitor'),
                      subtitle: s.tr(
                        'Pemantauan data tiap sensor IoT secara terpisah.',
                        'Individual monitoring tabs for each IoT sensor.',
                      ),
                    ),
                  ),
                  if (!widget.isPreview)
                    IconButton(
                      tooltip: s.tr('Muat ulang sensor', 'Refresh sensors'),
                      onPressed: _loading ? null : () => _loadSensors(),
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
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: InfoBanner(text: _error!),
              ),
            Container(
              decoration: BoxDecoration(
                color: palette.surface,
                border: Border(
                  top: BorderSide(color: palette.line),
                  bottom: BorderSide(color: palette.line),
                ),
              ),
              child: TabBar(
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                labelColor: palette.accent,
                unselectedLabelColor: palette.muted,
                indicatorColor: palette.accent,
                labelStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                ),
                tabs: [
                  Tab(
                    icon: const Icon(Icons.favorite_outline, size: 18),
                    text: s.tr('Heart Rate', 'Heart Rate'),
                  ),
                  Tab(
                    icon: const Icon(Icons.sync, size: 18),
                    text: s.tr('Cadence', 'Cadence'),
                  ),
                  Tab(
                    icon: const Icon(Icons.speed, size: 18),
                    text: s.tr('Speed', 'Speed'),
                  ),
                  Tab(
                    icon: const Icon(Icons.fitness_center_outlined, size: 18),
                    text: s.tr('Weight', 'Weight'),
                  ),
                  const Tab(
                    icon: Icon(Icons.wifi_outlined, size: 18),
                    text: 'MQTT',
                  ),
                ],
              ),
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _SingleSensorTab(
                    title: s.tr('Sensor Detak Jantung', 'Heart Rate Sensor'),
                    value: _fmt(_snapshot?.heartRate),
                    unit: 'BPM',
                    icon: Icons.favorite_outline,
                    accentColor: palette.danger,
                    history: _hrHistory.isNotEmpty
                        ? _hrHistory
                        : (widget.isPreview ? const [76, 82, 95, 110, 118, 115] : const []),
                    isPreview: widget.isPreview,
                    statusLabel: s.tr('Status Sensor', 'Sensor Status'),
                    statusValue: _snapshot?.heartRate != null
                        ? s.tr('Aktif', 'Active')
                        : s.tr('Menunggu pembacaan', 'Awaiting reading'),
                    rawNote: _snapshot?.timestamp != null
                        ? '${s.tr('Terakhir diperbarui', 'Last updated')}: ${_snapshot!.timestamp}'
                        : s.tr(
                            'Belum ada data pengukuran detak jantung.',
                            'No heart rate readings received yet.',
                          ),
                  ),
                  _SingleSensorTab(
                    title: s.tr('Sensor Cadence', 'Cadence Sensor'),
                    value: _fmt(_snapshot?.cadence),
                    unit: 'RPM',
                    icon: Icons.sync,
                    accentColor: palette.accent,
                    history: _cadenceHistory.isNotEmpty
                        ? _cadenceHistory
                        : (widget.isPreview ? const [58, 64, 72, 75, 70, 78] : const []),
                    isPreview: widget.isPreview,
                    statusLabel: s.tr('Status Sensor', 'Sensor Status'),
                    statusValue: _snapshot?.cadence != null
                        ? s.tr('Aktif', 'Active')
                        : s.tr('Menunggu pembacaan', 'Awaiting reading'),
                    rawNote: _snapshot?.timestamp != null
                        ? '${s.tr('Terakhir diperbarui', 'Last updated')}: ${_snapshot!.timestamp}'
                        : s.tr(
                            'Belum ada data pengukuran cadence.',
                            'No cadence readings received yet.',
                          ),
                  ),
                  _SingleSensorTab(
                    title: s.tr('Sensor Kecepatan', 'Speed Sensor'),
                    value: _fmt(_snapshot?.speed, decimals: 1),
                    unit: 'km/h',
                    icon: Icons.speed,
                    accentColor: const Color(0xFF0284C7),
                    history: _speedHistory.isNotEmpty
                        ? _speedHistory
                        : (widget.isPreview ? const [16, 19, 22, 24, 21, 25] : const []),
                    isPreview: widget.isPreview,
                    statusLabel: s.tr('Status Sensor', 'Sensor Status'),
                    statusValue: _snapshot?.speed != null
                        ? s.tr('Aktif', 'Active')
                        : s.tr('Menunggu pembacaan', 'Awaiting reading'),
                    rawNote: _snapshot?.timestamp != null
                        ? '${s.tr('Terakhir diperbarui', 'Last updated')}: ${_snapshot!.timestamp}'
                        : s.tr(
                            'Belum ada data pengukuran kecepatan.',
                            'No speed readings received yet.',
                          ),
                  ),
                  _SingleSensorTab(
                    title: s.tr('Sensor Berat / Beban', 'Weight Sensor'),
                    value: _fmt(_snapshot?.weightKg, decimals: 1),
                    unit: 'kg',
                    icon: Icons.fitness_center_outlined,
                    accentColor: amber,
                    history: _weightHistory.isNotEmpty
                        ? _weightHistory
                        : (widget.isPreview ? const [65, 65, 65, 65, 65] : const []),
                    isPreview: widget.isPreview,
                    statusLabel: s.tr('Status Sensor', 'Sensor Status'),
                    statusValue: _snapshot?.weightKg != null
                        ? s.tr('Aktif', 'Active')
                        : s.tr('Menunggu pembacaan', 'Awaiting reading'),
                    rawNote: _snapshot?.timestamp != null
                        ? '${s.tr('Terakhir diperbarui', 'Last updated')}: ${_snapshot!.timestamp}'
                        : s.tr(
                            'Belum ada data pengukuran berat.',
                            'No weight readings received yet.',
                          ),
                  ),
                  _MqttTab(snapshot: _snapshot),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SingleSensorTab extends StatelessWidget {
  const _SingleSensorTab({
    required this.title,
    required this.value,
    required this.unit,
    required this.icon,
    required this.accentColor,
    required this.history,
    required this.isPreview,
    required this.statusLabel,
    required this.statusValue,
    required this.rawNote,
  });

  final String title;
  final String value;
  final String unit;
  final IconData icon;
  final Color accentColor;
  final List<double> history;
  final bool isPreview;
  final String statusLabel;
  final String statusValue;
  final String rawNote;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);

    return PageBody(
      children: [
        SizedBox(
          height: 112,
          child: MetricCard(
            title: title,
            value: value,
            unit: unit,
            icon: icon,
            iconColor: accentColor,
          ),
        ),
        TrendChartPanel(
          title: '${s.tr('Grafik', 'Chart')} $title',
          subtitle: s.tr(
            'Perubahan pembacaan sensor dari waktu ke waktu.',
            'Sensor reading progression over time.',
          ),
          values: history,
          unit: unit,
          lineColor: accentColor,
          icon: icon,
          badgeText: isPreview ? s.tr('Sampel', 'Sample') : null,
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.tr('Detail Pembacaan', 'Reading Details'),
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 6),
              StatusLine(
                label: statusLabel,
                value: statusValue,
                color: value == '--' ? amber : accentColor,
              ),
              const SizedBox(height: 6),
              Text(
                rawNote,
                style: TextStyle(fontSize: 12, color: palette.muted),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _MqttTab extends StatelessWidget {
  const _MqttTab({required this.snapshot});

  final SensorSnapshot? snapshot;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final mqttConnected = snapshot?.mqttConnected ?? false;
    final deviceConnected = snapshot?.deviceConnected ?? false;

    return PageBody(
      children: [
        SizedBox(
          height: 112,
          child: MetricCard(
            title: 'MQTT Broker',
            value: snapshot == null
                ? '--'
                : (mqttConnected ? 'Online' : 'Offline'),
            unit: '',
            icon: Icons.wifi_outlined,
            iconColor: mqttConnected ? palette.accent : amber,
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.tr('Status Koneksi IoT', 'IoT Connection Status'),
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 8),
              StatusLine(
                label: 'MQTT Broker',
                value: mqttConnected ? 'Online' : 'Offline',
                color: mqttConnected ? palette.accent : amber,
              ),
              StatusLine(
                label: s.tr('Perangkat IoT', 'IoT Device'),
                value: deviceConnected
                    ? s.tr('Terhubung', 'Connected')
                    : s.tr('Belum terhubung', 'Not connected'),
                color: deviceConnected ? palette.accent : amber,
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.tr('Data Mentah Terbaru', 'Latest Raw Payload'),
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                snapshot?.rawPayload == null
                    ? s.tr(
                        'Belum ada payload sensor yang diterima.',
                        'No sensor payload received yet.',
                      )
                    : const JsonEncoder.withIndent('  ')
                        .convert(snapshot!.rawPayload),
                style: TextStyle(color: palette.muted, fontSize: 12),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
