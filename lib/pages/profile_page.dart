import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/admin_dashboard_page.dart';
import 'package:delivery_dash/pages/calorie_calculator_page.dart';
import 'package:delivery_dash/pages/control_room_page.dart';
import 'package:delivery_dash/pages/placeholder_page.dart';
import 'package:delivery_dash/pages/report_page.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/server_config_sheet.dart';

/// User profile page with account summary, secondary page navigation, and logout.
class ProfilePage extends StatelessWidget {
  const ProfilePage({
    super.key,
    required this.user,
    required this.onLogout,
  });

  final AuthUser user;
  final VoidCallback onLogout;

  void _pushPage(BuildContext context, Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final roleLabel = user.isPreview
        ? s.tr('Mode Pratinjau (Offline)', 'Preview Mode (Offline)')
        : (user.role.isEmpty ? 'User account' : user.role.toUpperCase());

    return PageBody(
      children: [
        PageHeading(
          title: s.tr('My Profile', 'My Profile'),
          subtitle: s.tr(
            'Kelola informasi akun Anda.',
            'Manage your account details.',
          ),
        ),
        Panel(
          child: Column(
            children: [
              const CircleAvatar(
                radius: 34,
                backgroundColor: lime,
                child: Icon(Icons.person, size: 34, color: olive),
              ),
              const SizedBox(height: 10),
              Text(
                user.displayName,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              if (user.name.isNotEmpty && user.email.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  user.email,
                  style: TextStyle(fontSize: 12, color: palette.muted),
                ),
              ],
              const SizedBox(height: 2),
              Text(
                roleLabel,
                style: TextStyle(fontSize: 12, color: palette.muted),
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Menu DeliveryDash',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              MenuRow(
                icon: Icons.calculate_outlined,
                title: 'Calorie Calculator',
                onTap: () => _pushPage(
                  context,
                  CalorieCalculatorPage(initialWeightKg: user.weightKg),
                ),
              ),
              Divider(height: 1, color: palette.line),
              MenuRow(
                icon: Icons.settings_remote_outlined,
                title: 'IoT Control Room',
                onTap: () => _pushPage(
                  context,
                  ControlRoomPage(isPreview: user.isPreview),
                ),
              ),
              Divider(height: 1, color: palette.line),
              MenuRow(
                icon: Icons.assessment_outlined,
                title: 'Reports',
                onTap: () => _pushPage(
                  context,
                  ReportPage(isPreview: user.isPreview),
                ),
              ),
              Divider(height: 1, color: palette.line),
              MenuRow(
                icon: Icons.admin_panel_settings_outlined,
                title: 'Admin Dashboard',
                onTap: () => _pushPage(
                  context,
                  AdminDashboardPage(isPreview: user.isPreview),
                ),
              ),
              Divider(height: 1, color: palette.line),
              MenuRow(
                icon: Icons.dns_outlined,
                title: s.tr('Pengaturan Server API', 'API Server Settings'),
                onTap: () => showServerConfigSheet(context),
              ),
              Divider(height: 1, color: palette.line),
              MenuRow(
                icon: Icons.settings_outlined,
                title: s.tr('Pengaturan akun', 'Account settings'),
                onTap: () => _pushPage(
                  context,
                  PlaceholderPage(
                    title: s.tr('Pengaturan akun', 'Account settings'),
                    subtitle: s.tr(
                      'Pengaturan akun DeliveryDash.',
                      'DeliveryDash account settings.',
                    ),
                    details: [
                      s.tr('Informasi profil', 'Profile information'),
                      s.tr('Ubah password', 'Change password'),
                      s.tr('Preferensi akun', 'Account preferences'),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: onLogout,
            icon: const Icon(Icons.logout),
            label: Text(s.tr('Keluar', 'Log out')),
            style: OutlinedButton.styleFrom(
              foregroundColor: palette.accent,
              side: BorderSide(color: palette.line),
              padding: const EdgeInsets.all(14),
            ),
          ),
        ),
      ],
    );
  }
}
