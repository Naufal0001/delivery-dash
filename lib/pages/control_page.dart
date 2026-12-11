import 'package:flutter/material.dart';
import 'package:delivery_dash/pages/control_room_page.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Quick device control tab with switches and navigation to the full Control Room.
class ControlPage extends StatefulWidget {
  const ControlPage({
    super.key,
    this.showAppBar = false,
    this.isPreview = false,
  });

  final bool showAppBar;
  final bool isPreview;

  @override
  State<ControlPage> createState() => _ControlPageState();
}

class _ControlPageState extends State<ControlPage> {
  DeviceControlState _state = const DeviceControlState();
  bool _loading = false;
  String? _error;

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

  Future<void> _toggleBuzzer(bool value) async {
    final prev = _state;
    setState(() => _state = _state.copyWith(buzzerOn: value));
    if (widget.isPreview) return;

    try {
      await ApiService.setBuzzer(value);
      if (!mounted) return;
      showAppNotice(context, 'Buzzer ${value ? 'ON' : 'OFF'} dikirim ke server.');
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _state = prev);
      showAppNotice(context, e.message);
    }
  }

  Future<void> _toggleAutomation(bool value) async {
    final prev = _state;
    setState(() => _state = _state.copyWith(automationEnabled: value));
    if (widget.isPreview) return;

    try {
      await ApiService.setAutomation(value);
      if (!mounted) return;
      showAppNotice(
        context,
        'Aturan keselamatan otomatis ${value ? 'diaktifkan' : 'dinonaktifkan'}.',
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _state = prev);
      showAppNotice(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final body = PageBody(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Expanded(
              child: PageHeading(
                title: 'Device Control',
                subtitle: 'Kendali cepat perangkat dan aturan keselamatan.',
              ),
            ),
            if (!widget.isPreview)
              IconButton(
                tooltip: 'Muat ulang status',
                onPressed: _loading ? null : _loadStatus,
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
        if (widget.isPreview)
          const InfoBanner(
            text:
                'Mode pratinjau. Perubahan kontrol belum dikirim ke perangkat atau broker MQTT.',
          )
        else if (_error != null)
          InfoBanner(text: _error!),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Controlling Buzzer',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Kendali buzzer peringatan secara manual.',
                style: TextStyle(fontSize: 12, color: muted),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                activeThumbColor: olive,
                title: Text(
                  'Buzzer ${_state.buzzerOn ? 'ON' : 'OFF'}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    color: ink,
                  ),
                ),
                subtitle: const Text('Manual warning control'),
                value: _state.buzzerOn,
                onChanged: _toggleBuzzer,
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Aturan Otomatisasi Keselamatan',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                activeThumbColor: olive,
                title: const Text(
                  'Automatic safety rules',
                  style: TextStyle(fontWeight: FontWeight.w700, color: ink),
                ),
                subtitle: const Text('Aktifkan aturan otomatis'),
                value: _state.automationEnabled,
                onChanged: _toggleAutomation,
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Connection status',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              const SizedBox(height: 7),
              StatusLine(
                label: 'MQTT broker',
                value: _state.mqttConnected ? 'Terhubung' : 'Belum terhubung',
                color: _state.mqttConnected ? olive : amber,
              ),
              StatusLine(
                label: 'IoT device',
                value: _state.deviceConnected ? 'Terhubung' : 'Belum terhubung',
                color: _state.deviceConnected ? olive : amber,
              ),
            ],
          ),
        ),
        Panel(
          child: MenuRow(
            icon: Icons.settings_remote_outlined,
            title: 'Buka IoT Control Room',
            subtitle: 'Pantau status koneksi, telemetri, dan kendali lanjutan',
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => ControlRoomPage(isPreview: widget.isPreview),
                ),
              );
            },
          ),
        ),
      ],
    );

    if (!widget.showAppBar) {
      return body;
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Device Control',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: body,
    );
  }
}