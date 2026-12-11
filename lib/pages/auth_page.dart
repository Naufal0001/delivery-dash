import 'package:flutter/material.dart';
import 'package:delivery_dash/app_shell.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/server_config_sheet.dart';

/// Authentication page connected to [AuthService] with offline preview fallback.
class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _rfidController = TextEditingController();
  bool _showPassword = false;
  bool _isRegister = false;
  bool _isLoading = false;
  String _method = 'password';
  String? _errorMessage;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _rfidController.dispose();
    super.dispose();
  }

  void _navigateToShell(AuthUser user) {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => AppShell(user: user)),
    );
  }

  Future<void> _submitAuth() async {
    FocusScope.of(context).unfocus();
    setState(() => _errorMessage = null);

    if (!_isRegister && _method == 'rfid') {
      final uid = _rfidController.text.trim();
      if (uid.isEmpty) {
        setState(() => _errorMessage = 'Masukkan UID kartu RFID terlebih dahulu.');
        return;
      }
      await _runAuthCall(() => AuthService.loginRfid(rfidUid: uid));
      return;
    }

    final email = _emailController.text.trim();
    final password = _passwordController.text;

    if (_isRegister && _nameController.text.trim().isEmpty) {
      setState(() => _errorMessage = 'Nama lengkap wajib diisi.');
      return;
    }
    if (email.isEmpty || !email.contains('@')) {
      setState(() => _errorMessage = 'Masukkan alamat email yang valid.');
      return;
    }
    if (password.isEmpty) {
      setState(() => _errorMessage = 'Password wajib diisi.');
      return;
    }

    if (_isRegister) {
      await _runAuthCall(
        () => AuthService.register(
          name: _nameController.text,
          email: email,
          password: password,
        ),
      );
    } else {
      await _runAuthCall(
        () => AuthService.loginManual(email: email, password: password),
      );
    }
  }

  Future<void> _runAuthCall(Future<AuthUser> Function() call) async {
    setState(() => _isLoading = true);
    try {
      final user = await call();
      if (!mounted) return;
      _navigateToShell(user);
    } on AuthException catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _errorMessage =
            'Terjadi kesalahan tak terduga saat menghubungi server.',
      );
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  void _enterPreview() {
    _navigateToShell(
      AuthUser.preview(email: _emailController.text.trim()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 62,
                        height: 62,
                        decoration: BoxDecoration(
                          color: olive,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        child: const Icon(
                          Icons.pedal_bike_rounded,
                          color: lime,
                          size: 34,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Pengaturan Server API',
                        onPressed: _isLoading
                            ? null
                            : () => showServerConfigSheet(context),
                        icon: Icon(Icons.dns_outlined, color: palette.accent),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'DeliveryDash',
                    style: TextStyle(
                      fontSize: 30,
                      fontWeight: FontWeight.w900,
                      color: palette.ink,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'Bicycle activity monitor',
                    style: TextStyle(color: palette.muted),
                  ),
                  const SizedBox(height: 30),
                  Panel(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Kicker(_isRegister ? 'CREATE ACCOUNT' : 'WELCOME BACK'),
                        Text(
                          _isRegister
                              ? 'Register for DeliveryDash'
                              : 'Log in to DeliveryDash',
                          style: TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                            color: palette.ink,
                          ),
                        ),
                        const SizedBox(height: 5),
                        Text(
                          _isRegister
                              ? 'Buat akun baru untuk memantau aktivitas bersepeda.'
                              : 'Masuk menggunakan akun User atau Admin Anda.',
                          style: TextStyle(color: palette.muted, height: 1.4),
                        ),
                        const SizedBox(height: 18),
                        if (!_isRegister) ...[
                          SegmentedButton<String>(
                            segments: const [
                              ButtonSegment(
                                value: 'password',
                                label: Text('Email & Password'),
                              ),
                              ButtonSegment(value: 'rfid', label: Text('RFID')),
                            ],
                            selected: {_method},
                            onSelectionChanged: _isLoading
                                ? null
                                : (value) => setState(() {
                                      _method = value.first;
                                      _errorMessage = null;
                                    }),
                          ),
                          const SizedBox(height: 15),
                        ],
                        if (_errorMessage != null) ...[
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFEE4E2),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Icon(
                                  Icons.error_outline,
                                  color: softRed,
                                  size: 18,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _errorMessage!,
                                    style: const TextStyle(
                                      color: softRed,
                                      fontSize: 12,
                                      height: 1.4,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                        ],
                        if (_isRegister || _method == 'password') ...[
                          if (_isRegister) ...[
                            const FieldLabel('Nama Lengkap'),
                            TextField(
                              controller: _nameController,
                              enabled: !_isLoading,
                              textCapitalization: TextCapitalization.words,
                              decoration: const InputDecoration(
                                hintText: 'Masukkan nama lengkap',
                              ),
                            ),
                            const SizedBox(height: 12),
                          ],
                          const FieldLabel('Email'),
                          TextField(
                            controller: _emailController,
                            enabled: !_isLoading,
                            keyboardType: TextInputType.emailAddress,
                            decoration: const InputDecoration(
                              hintText: 'nama@email.com',
                            ),
                          ),
                          const SizedBox(height: 12),
                          const FieldLabel('Password'),
                          TextField(
                            controller: _passwordController,
                            enabled: !_isLoading,
                            obscureText: !_showPassword,
                            onSubmitted: (_) => _isLoading ? null : _submitAuth(),
                            decoration: InputDecoration(
                              hintText: 'Masukkan password',
                              suffixIcon: IconButton(
                                onPressed: () => setState(
                                  () => _showPassword = !_showPassword,
                                ),
                                icon: Icon(
                                  _showPassword
                                      ? Icons.visibility_off
                                      : Icons.visibility,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 18),
                          PrimaryButton(
                            label: _isLoading
                                ? 'Menghubungkan...'
                                : (_isRegister
                                      ? 'Daftar & masuk'
                                      : 'Masuk ke aplikasi'),
                            onPressed: _isLoading ? null : _submitAuth,
                          ),
                        ] else ...[
                          const InfoBanner(
                            text:
                                'Masukkan UID kartu RFID atau tempelkan kartu ke reader untuk masuk ke akun Anda.',
                          ),
                          const SizedBox(height: 12),
                          const FieldLabel('UID Kartu RFID'),
                          TextField(
                            controller: _rfidController,
                            enabled: !_isLoading,
                            decoration: const InputDecoration(
                              hintText: 'Contoh: A1B2C3D4',
                            ),
                          ),
                          const SizedBox(height: 15),
                          PrimaryButton(
                            label: _isLoading
                                ? 'Memverifikasi RFID...'
                                : 'Masuk dengan RFID',
                            onPressed: _isLoading ? null : _submitAuth,
                          ),
                        ],
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          child: OutlinedButton(
                            onPressed: _isLoading ? null : _enterPreview,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: palette.accent,
                              side: BorderSide(color: palette.line),
                              padding: const EdgeInsets.symmetric(vertical: 13),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            child: const Text(
                              'Mode Pratinjau (Offline)',
                              style: TextStyle(fontWeight: FontWeight.w700),
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Align(
                          alignment: Alignment.centerLeft,
                          child: TextButton(
                            onPressed: _isLoading
                                ? null
                                : () => setState(() {
                                      _isRegister = !_isRegister;
                                      _method = 'password';
                                      _errorMessage = null;
                                    }),
                            style: TextButton.styleFrom(
                              padding: EdgeInsets.zero,
                              foregroundColor: palette.accent,
                            ),
                            child: Text(
                              _isRegister
                                  ? 'Sudah punya akun? Masuk'
                                  : 'Belum punya akun? Daftar',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 24),
                  Center(
                    child: Text(
                      'Ride. Deliver. Progress.',
                      style: TextStyle(color: palette.muted, fontSize: 12),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
