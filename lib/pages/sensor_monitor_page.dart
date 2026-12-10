import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Displays live/recent IoT sensor metrics, trend chart, and raw payload preview.
class SensorMonitorPage extends StatefulWidget {
  const SensorMonitorPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<SensorMonitorPage> createState() => _SensorMonitorPageState();
}

class _SensorMonitorPageState extends State<SensorMonitorPage> {
  SensorSnapshot? _snapshot;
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
    final mqttLabel = _snapshot == null
        ? '--'
        : (_snapshot!.mqttConnected ? 'Online' : 'Offline');

    return PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Expanded(
              child: PageHeading(
                title: 'Sensor Monitor',
                subtitle: 'Pemantauan data sensor IoT.',
              ),
            ),
            if (!widget.isPreview)
              IconButton(
                tooltip: 'Muat ulang sensor',
                onPressed: _loading ? null : () => _loadSensors(),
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
          'Cuplikan Pembacaan Sensor Terkini',
          style: TextStyle(
            fontSize: 16,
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
              title: 'Heart rate',
              value: _fmt(_snapshot?.heartRate),
              unit: 'BPM',
              icon: Icons.favorite_outline,
              iconColor: softRed,
            ),
            MetricCard(
              title: 'Cadence',
              value: _fmt(_snapshot?.cadence),
              unit: 'RPM',
              icon: Icons.sync,
            ),
            MetricCard(
              title: 'Weight',
              value: _fmt(_snapshot?.weightKg, decimals: 1),
              unit: 'kg',
              icon: Icons.fitness_center_outlined,
            ),
            MetricCard(
              title: 'MQTT',
              value: mqttLabel,
              unit: '',
              icon: Icons.wifi_outlined,
            ),
          ],
        ),
        const Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Tren Perubahan Sensor',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              SizedBox(height: 12),
              PlaceholderChart(),
              SizedBox(height: 8),
              Text(
                'Grafik akan tampil setelah data sensor diterima.',
                style: TextStyle(fontSize: 11, color: muted),
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Data Mentah Terbaru',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                _snapshot?.rawPayload == null
                    ? 'Belum ada data pengukuran.'
                    : const JsonEncoder.withIndent('  ')
                        .convert(_snapshot!.rawPayload),
                style: const TextStyle(color: muted, fontSize: 12),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
