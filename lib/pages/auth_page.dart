import 'package:flutter/material.dart';
import 'package:delivery_dash/app_shell.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/services/nfc_card_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/brand_logo.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/server_config_sheet.dart';

/// Authentication page connected to [AuthService] with offline preview fallback.
class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> with WidgetsBindingObserver {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _showPassword = false;
  bool _isRegister = false;
  bool _isLoading = false;
  bool _navigated = false;
  bool _cardLogin = false; // true saat login berasal dari tap kartu
  NfcStatus _nfcStatus = NfcStatus.unsupported;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _startNfc();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    NfcCardService.stopListening();
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Sesi NFC berhenti saat aplikasi ke background; nyalakan lagi.
    if (state == AppLifecycleState.resumed) _startNfc();
  }

  /// Dengarkan kartu sepanjang halaman login terbuka: user cukup menempelkan
  /// kartu ke HP, tanpa memilih mode RFID terlebih dahulu.
  Future<void> _startNfc() async {
    final status = await NfcCardService.startListening(_onCardTapped);
    if (!mounted) {
      await NfcCardService.stopListening();
      return;
    }
    setState(() => _nfcStatus = status);
  }

  Future<void> _onCardTapped(String uid) async {
    if (!mounted || _navigated || _isLoading || _isRegister) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _errorMessage = null;
      _cardLogin = true;
    });
    await _runAuthCall(() => AuthService.loginRfid(rfidUid: uid));
    if (mounted) setState(() => _cardLogin = false);
  }

  void _navigateToShell(AuthUser user) {
    if (_navigated) return;
    _navigated = true;
    NfcCardService.stopListening();
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => AppShell(user: user)),
    );
  }

  Future<void> _submitAuth() async {
    FocusScope.of(context).unfocus();
    setState(() => _errorMessage = null);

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
                      const BrandLogo(size: 66),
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
                          _NfcTapHint(
                            status: _nfcStatus,
                            verifying: _isLoading && _cardLogin,
                            onRecheck: _startNfc,
                          ),
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              Expanded(child: Divider(color: palette.line)),
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                                child: Text(
                                  AppStrings.of(context).orUseEmail,
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: palette.muted,
                                  ),
                                ),
                              ),
                              Expanded(child: Divider(color: palette.line)),
                            ],
                          ),
                          const SizedBox(height: 14),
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
                        ...[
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


/// Petunjuk "tempel kartu" di halaman login (animasi berdenyut saat siap).
class _NfcTapHint extends StatefulWidget {
  const _NfcTapHint({
    required this.status,
    required this.verifying,
    required this.onRecheck,
  });

  final NfcStatus status;
  final bool verifying;
  final VoidCallback onRecheck;

  @override
  State<_NfcTapHint> createState() => _NfcTapHintState();
}

class _NfcTapHintState extends State<_NfcTapHint>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  );

  @override
  void initState() {
    super.initState();
    _sync();
  }

  @override
  void didUpdateWidget(covariant _NfcTapHint old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    final shouldPulse = widget.status == NfcStatus.available;
    if (shouldPulse && !_pulse.isAnimating) {
      _pulse.repeat(reverse: true);
    } else if (!shouldPulse && _pulse.isAnimating) {
      _pulse.stop();
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);

    late final String title;
    late final String body;
    switch (widget.status) {
      case NfcStatus.available:
        title = widget.verifying ? s.nfcVerifying : s.nfcReadyTitle;
        body = s.nfcReadyBody;
      case NfcStatus.disabled:
        title = 'NFC';
        body = s.nfcDisabledBody;
      case NfcStatus.unsupported:
        title = 'NFC';
        body = s.nfcUnsupportedBody;
    }

    final active = widget.status == NfcStatus.available;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: palette.bannerBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: palette.line),
      ),
      child: Row(
        children: [
          ScaleTransition(
            scale: Tween(begin: 0.9, end: 1.12).animate(
              CurvedAnimation(parent: _pulse, curve: Curves.easeInOut),
            ),
            child: widget.verifying
                ? SizedBox(
                    width: 30,
                    height: 30,
                    child: CircularProgressIndicator(
                      strokeWidth: 3,
                      color: palette.accent,
                    ),
                  )
                : Icon(
                    Icons.contactless_rounded,
                    size: 32,
                    color: active ? palette.accent : palette.muted,
                  ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  body,
                  style: TextStyle(
                    fontSize: 11,
                    height: 1.4,
                    color: palette.muted,
                  ),
                ),
                if (widget.status == NfcStatus.disabled)
                  TextButton(
                    onPressed: widget.onRecheck,
                    style: TextButton.styleFrom(
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 28),
                      foregroundColor: palette.accent,
                    ),
                    child: Text(
                      s.nfcRecheck,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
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
