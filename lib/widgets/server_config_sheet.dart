import 'package:flutter/material.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Opens a bottom sheet to configure and test the backend API base URL.
Future<void> showServerConfigSheet(BuildContext context) async {
  final currentUrl = await AuthService.getEffectiveBaseUrl();
  if (!context.mounted) return;
  final palette = AppPalette.of(context);

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: palette.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (ctx) => _ServerConfigSheet(initialUrl: currentUrl),
  );
}

class _ServerConfigSheet extends StatefulWidget {
  const _ServerConfigSheet({required this.initialUrl});

  final String initialUrl;

  @override
  State<_ServerConfigSheet> createState() => _ServerConfigSheetState();
}

class _ServerConfigSheetState extends State<_ServerConfigSheet> {
  late final TextEditingController _urlController;
  bool _testing = false;
  bool? _reachable;

  @override
  void initState() {
    super.initState();
    _urlController = TextEditingController(text: widget.initialUrl);
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _saveAndTest() async {
    final entered = _urlController.text.trim();
    if (entered.isEmpty) {
      await AuthService.setCustomBaseUrl(null);
    } else {
      await AuthService.setCustomBaseUrl(entered);
    }

    setState(() {
      _testing = true;
      _reachable = null;
    });

    final ok = await AuthService.checkServerReachable();
    if (!mounted) return;
    setState(() {
      _testing = false;
      _reachable = ok;
    });
  }

  Future<void> _resetDefault() async {
    await AuthService.setCustomBaseUrl(null);
    final def = await AuthService.getEffectiveBaseUrl();
    if (!mounted) return;
    setState(() {
      _urlController.text = def;
      _reachable = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Kicker('BACKEND CONNECTION'),
          Text(
            'Pengaturan URL Server API',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: palette.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Gunakan http://10.0.2.2:8080/api untuk Android Emulator, http://localhost:8080/api untuk Desktop/Web, atau IP LAN komputer server untuk perangkat fisik.',
            style: TextStyle(fontSize: 12, color: palette.muted, height: 1.4),
          ),
          const SizedBox(height: 14),
          const FieldLabel('Base URL API'),
          TextField(
            controller: _urlController,
            keyboardType: TextInputType.url,
            decoration: const InputDecoration(
              hintText: 'http://10.0.2.2:8080/api',
            ),
          ),
          if (_reachable != null) ...[
            const SizedBox(height: 10),
            StatusLine(
              label: 'Status Server',
              value: _reachable! ? 'Terhubung' : 'Tidak dapat dijangkau',
              color: _reachable! ? palette.accent : palette.danger,
            ),
          ],
          const SizedBox(height: 14),
          PrimaryButton(
            label: _testing ? 'Menguji koneksi...' : 'Simpan & Uji Koneksi',
            onPressed: _testing ? null : _saveAndTest,
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: TextButton(
              onPressed: _testing ? null : _resetDefault,
              style: TextButton.styleFrom(foregroundColor: palette.muted),
              child: const Text('Reset ke URL Default'),
            ),
          ),
        ],
      ),
    );
  }
}
