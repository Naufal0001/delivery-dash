import 'package:flutter/material.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Full IoT Control Room page for monitoring connection, buzzer, and safety rules.
class ControlRoomPage extends StatefulWidget {
  const ControlRoomPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<ControlRoomPage> createState() => _ControlRoomPageState();
}

class _ControlRoomPageState extends State<ControlRoomPage> {
  DeviceControlState _state = const DeviceControlState();
  bool _loading = false;
  String? _error;
  String? _lastCommandLog;

  @override
  void initState() {
    super.initState();
    if (!widget.isPreview) {
      _loadStatus();
    }
  }

  Future<void> _loadStatus() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final fetched = await ApiService.fetchControlStatus();
      if (!mounted) return;
      setState(() => _state = fetched);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _updateBuzzer(bool value) async {
    final prev = _state;
    setState(() => _state = _state.copyWith(buzzerOn: value));
    if (widget.isPreview) {
      showAppNotice(
        context,
        'Buzzer diubah ke ${value ? 'ON' : 'OFF'} (pratinjau).',
      );
      return;
    }

    try {
      await ApiService.setBuzzer(value);
      if (!mounted) return;
      setState(() => _lastCommandLog = 'Buzzer -> ${value ? 'ON' : 'OFF'}');
      showAppNotice(context, 'Perintah buzzer ${value ? 'ON' : 'OFF'} dikirim.');
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _state = prev);
      showAppNotice(context, e.message);
    }
  }

  Future<void> _updateAutomation(bool value) async {
    final prev = _state;
    setState(() => _state = _state.copyWith(automationEnabled: value));
    if (widget.isPreview) return;

    try {
      await ApiService.setAutomation(value);
      if (!mounted) return;
      setState(() => _lastCommandLog = 'Safety rules -> ${value ? 'ON' : 'OFF'}');
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _state = prev);
      showAppNotice(context, e.message);
    }
  }

  Future<void> _updateLed(bool value) async {
    final prev = _state;
    setState(() => _state = _state.copyWith(ledOn: value));
    if (widget.isPreview) return;

    try {
      await ApiService.setLed(value);
      if (!mounted) return;
      setState(() => _lastCommandLog = 'Status LED -> ${value ? 'ON' : 'OFF'}');
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _state = prev);
      showAppNotice(context, e.message);
    }
  }

  Future<void> _pingDevice() async {
    if (widget.isPreview) {
      showAppNotice(
        context,
        'Ping perangkat dalam mode pratinjau. Broker MQTT belum terhubung.',
      );
      return;
    }
    try {
      final msg = await ApiService.pingDevice();
      if (!mounted) return;
      setState(() => _lastCommandLog = msg);
      showAppNotice(context, msg);
    } on ApiException catch (e) {
      if (!mounted) return;
      showAppNotice(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'IoT Control Room',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          if (!widget.isPreview)
            IconButton(
              tooltip: 'Muat ulang',
              onPressed: _loading ? null : _loadStatus,
              icon: const Icon(Icons.refresh),
            ),
        ],
      ),
      body: PageBody(
        children: [
          const PageHeading(
            title: 'IoT Control Room',
            subtitle: 'Pusat pemantauan dan pengendalian perangkat.',
          ),
          if (widget.isPreview)
            const InfoBanner(
              text:
                  'Mode pratinjau. Perintah MQTT akan aktif setelah broker dan perangkat IoT dihubungkan.',
            )
          else if (_error != null)
            InfoBanner(text: _error!),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Connection status',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 7),
                StatusLine(
                  label: 'MQTT broker',
                  value: _state.mqttConnected ? 'Terhubung' : 'Belum terhubung',
                  color: _state.mqttConnected ? palette.accent : amber,
                ),
                StatusLine(
                  label: 'IoT device',
                  value: _state.deviceConnected ? 'Terhubung' : 'Belum terhubung',
                  color: _state.deviceConnected ? palette.accent : amber,
                ),
                StatusLine(
                  label: 'Telemetry stream',
                  value: _state.deviceConnected ? 'Aktif' : 'Menunggu data',
                  color: _state.deviceConnected ? palette.accent : palette.muted,
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Perangkat & Aktuator',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  activeThumbColor: palette.accent,
                  title: Text(
                    'Buzzer ${_state.buzzerOn ? 'ON' : 'OFF'}',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: palette.ink,
                    ),
                  ),
                  subtitle: const Text('Manual warning control'),
                  value: _state.buzzerOn,
                  onChanged: _updateBuzzer,
                ),
                Divider(height: 1, color: palette.line),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  activeThumbColor: palette.accent,
                  title: Text(
                    'Automatic safety rules',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: palette.ink,
                    ),
                  ),
                  subtitle: const Text('Aktifkan aturan keselamatan otomatis'),
                  value: _state.automationEnabled,
                  onChanged: _updateAutomation,
                ),
                Divider(height: 1, color: palette.line),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  activeThumbColor: palette.accent,
                  title: Text(
                    'Status LED ${_state.ledOn ? 'ON' : 'OFF'}',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: palette.ink,
                    ),
                  ),
                  subtitle: const Text('Indikator visual pada perangkat sepeda'),
                  value: _state.ledOn,
                  onChanged: _updateLed,
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Log Perintah',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _lastCommandLog ??
                      'Belum ada perintah yang dikirim ke broker MQTT.',
                  style: TextStyle(color: palette.muted, fontSize: 12),
                ),
                const SizedBox(height: 12),
                PrimaryButton(
                  label: 'Ping Perangkat IoT',
                  icon: Icons.wifi_tethering,
                  onPressed: _pingDevice,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
