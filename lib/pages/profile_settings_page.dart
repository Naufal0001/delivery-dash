import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/theme/app_settings.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/server_config_sheet.dart';

/// Pengaturan profil: info akun, bahasa, mode gelap/terang, dan server API.
///
/// Bahasa & tema dipindahkan ke sini dari AppBar.
class ProfileSettingsPage extends StatelessWidget {
  const ProfileSettingsPage({super.key, required this.user});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final settings = AppSettingsScope.of(context);

    final title = s.tr('Pengaturan Profil', 'Profile Settings');

    return Scaffold(
      appBar: AppBar(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: PageBody(
        children: [
          PageHeading(
            title: title,
            subtitle: s.tr(
              'Atur informasi akun dan preferensi tampilan.',
              'Manage your account info and display preferences.',
            ),
            kicker: 'PROFILE',
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _SectionTitle(s.tr('Informasi akun', 'Account information')),
                _InfoRow(s.tr('Nama', 'Name'), user.displayName),
                if (user.email.isNotEmpty) _InfoRow('Email', user.email),
                _InfoRow(
                  s.tr('Peran', 'Role'),
                  user.isPreview
                      ? s.tr('Pratinjau (Offline)', 'Preview (Offline)')
                      : (user.role.isEmpty ? 'USER' : user.role.toUpperCase()),
                ),
                if (user.weightKg != null)
                  _InfoRow(
                    s.tr('Berat badan', 'Body weight'),
                    '${user.weightKg!.toStringAsFixed(1)} kg',
                  ),
                if (user.heightCm != null)
                  _InfoRow(
                    s.tr('Tinggi badan', 'Height'),
                    '${user.heightCm!.toStringAsFixed(0)} cm',
                  ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _SectionTitle(s.tr('Tampilan & bahasa', 'Display & language')),
                ListTile(
                  key: const Key('language_toggle_button'),
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(Icons.language, color: palette.accent),
                  title: Text(
                    s.tr('Bahasa', 'Language'),
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: palette.ink,
                    ),
                  ),
                  subtitle: Text(
                    settings.isEnglish ? 'English' : 'Bahasa Indonesia',
                    style: TextStyle(fontSize: 11, color: palette.muted),
                  ),
                  trailing: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: palette.bannerBg,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: palette.line),
                    ),
                    child: Text(
                      settings.isEnglish ? 'EN' : 'ID',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: palette.bannerFg,
                      ),
                    ),
                  ),
                  onTap: settings.toggleLanguage,
                ),
                Divider(height: 1, color: palette.line),
                SwitchListTile(
                  key: const Key('theme_toggle_button'),
                  contentPadding: EdgeInsets.zero,
                  secondary: Icon(
                    settings.isDark
                        ? Icons.dark_mode_outlined
                        : Icons.light_mode_outlined,
                    color: palette.accent,
                  ),
                  title: Text(
                    s.tr('Mode gelap', 'Dark mode'),
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: palette.ink,
                    ),
                  ),
                  subtitle: Text(
                    settings.isDark
                        ? s.tr('Tema gelap aktif', 'Dark theme on')
                        : s.tr('Tema terang aktif', 'Light theme on'),
                    style: TextStyle(fontSize: 11, color: palette.muted),
                  ),
                  value: settings.isDark,
                  onChanged: (_) => settings.toggleTheme(),
                ),
              ],
            ),
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _SectionTitle(s.tr('Keamanan & koneksi', 'Security & connection')),
                MenuRow(
                  icon: Icons.lock_outline,
                  title: s.tr('Ubah password', 'Change password'),
                  onTap: () => showAppNotice(
                    context,
                    s.tr(
                      'Fitur ubah password belum tersedia.',
                      'Change password is not available yet.',
                    ),
                  ),
                ),
                Divider(height: 1, color: palette.line),
                MenuRow(
                  icon: Icons.dns_outlined,
                  title: s.tr('Pengaturan Server API', 'API Server Settings'),
                  onTap: () => showServerConfigSheet(context),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.w800,
          color: palette.ink,
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(
              label,
              style: TextStyle(fontSize: 12, color: palette.muted),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: palette.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
