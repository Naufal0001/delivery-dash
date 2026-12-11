import 'package:flutter/material.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// System administration page for user overview, RFID registration, and logs.
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({super.key, this.isPreview = false});

  final bool isPreview;

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  final _rfidUidController = TextEditingController();
  AdminOverview _overview = const AdminOverview();
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (!widget.isPreview) {
      _loadOverview();
    }
  }

  @override
  void dispose() {
    _rfidUidController.dispose();
    super.dispose();
  }

  Future<void> _loadOverview() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final fetched = await ApiService.fetchAdminOverview();
      if (!mounted) return;
      setState(() => _overview = fetched);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _registerRfid() async {
    final uid = _rfidUidController.text.trim();
    if (uid.isEmpty) {
      showAppNotice(context, 'Masukkan UID kartu RFID terlebih dahulu.');
      return;
    }

    if (widget.isPreview) {
      _rfidUidController.clear();
      showAppNotice(
        context,
        'Registrasi RFID "$uid" disimpan sementara (mode pratinjau).',
      );
      return;
    }

    try {
      final msg = await ApiService.registerRfidCard(uid);
      if (!mounted) return;
      _rfidUidController.clear();
      showAppNotice(context, msg);
      _loadOverview();
    } on ApiException catch (e) {
      if (!mounted) return;
      showAppNotice(context, e.message);
    }
  }

  Future<void> _endAllSessions() async {
    if (widget.isPreview) {
      showAppNotice(context, 'Tidak ada sesi aktif yang perlu diakhiri.');
      return;
    }
    try {
      final msg = await ApiService.endAllActiveSessions();
      if (!mounted) return;
      showAppNotice(context, msg);
      _loadOverview();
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
          'Admin Dashboard',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          if (!widget.isPreview)
            IconButton(
              tooltip: 'Muat ulang',
              onPressed: _loading ? null : _loadOverview,
              icon: const Icon(Icons.refresh),
            ),
        ],
      ),
      body: PageBody(
        children: [
          const PageHeading(
            title: 'Admin Dashboard',
            subtitle: 'Panel pengelolaan sistem DeliveryDash.',
          ),
          if (widget.isPreview)
            const InfoBanner(
              text:
                  'Mode pratinjau. Data pengguna, registrasi RFID, dan log sistem akan terhubung ke backend.',
            )
          else if (_error != null)
            InfoBanner(text: _error!),
          Text(
            'Overview Pengguna & Sesi',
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
                title: 'Total Pengguna',
                value: '${_overview.totalUsers}',
                unit: 'akun',
                icon: Icons.people_outline,
              ),
              MetricCard(
                title: 'Sesi Aktif',
                value: '${_overview.activeSessions}',
                unit: 'sesi',
                icon: Icons.directions_bike_outlined,
              ),
              MetricCard(
                title: 'Kartu RFID',
                value: '${_overview.rfidCards}',
                unit: 'kartu',
                icon: Icons.nfc_outlined,
              ),
              MetricCard(
                title: 'System Logs',
                value: '${_overview.systemLogsCount}',
                unit: 'entri',
                icon: Icons.receipt_long_outlined,
                iconColor: amber,
              ),
            ],
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Registrasi Kartu RFID',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Daftarkan UID kartu RFID baru untuk autentikasi pengendara.',
                  style: TextStyle(fontSize: 12, color: palette.muted),
                ),
                const SizedBox(height: 12),
                const FieldLabel('UID Kartu RFID'),
                TextField(
                  controller: _rfidUidController,
                  decoration: const InputDecoration(hintText: 'Contoh: A1B2C3D4'),
                ),
                const SizedBox(height: 12),
                PrimaryButton(
                  label: 'Daftarkan Kartu RFID',
                  onPressed: _registerRfid,
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Manajemen Pengguna & Sesi',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _overview.activeSessions > 0
                      ? 'Terdapat ${_overview.activeSessions} sesi aktif.'
                      : 'Belum ada pengguna atau sesi aktif dari server.',
                  style: TextStyle(color: palette.muted, fontSize: 12),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: _endAllSessions,
                    icon: Icon(
                      Icons.stop_circle_outlined,
                      color: palette.danger,
                    ),
                    label: const Text('Akhiri Semua Sesi Aktif'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: palette.danger,
                      side: BorderSide(color: palette.line),
                      padding: const EdgeInsets.all(14),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'System Logs',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 6),
                if (_overview.recentLogs.isEmpty)
                  Text(
                    'Belum ada log sistem yang tercatat.',
                    style: TextStyle(color: palette.muted, fontSize: 12),
                  )
                else
                  ..._overview.recentLogs.map(
                    (log) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Text(
                        log,
                        style: TextStyle(color: palette.ink, fontSize: 12),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
