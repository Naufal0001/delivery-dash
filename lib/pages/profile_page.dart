import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/admin_dashboard_page.dart';
import 'package:delivery_dash/pages/calorie_calculator_page.dart';
import 'package:delivery_dash/pages/control_room_page.dart';
import 'package:delivery_dash/pages/profile_settings_page.dart';
import 'package:delivery_dash/pages/report_page.dart';
import 'package:delivery_dash/services/profile_photo_service.dart';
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

  Future<void> _changePhoto(BuildContext context) async {
    final s = AppStrings.of(context);
    final photo = ProfilePhotoService.instance;
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_camera_outlined),
              title: Text(s.tr('Ambil foto', 'Take a photo')),
              onTap: () => Navigator.pop(ctx, 'camera'),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: Text(s.tr('Pilih dari galeri', 'Choose from gallery')),
              onTap: () => Navigator.pop(ctx, 'gallery'),
            ),
            if (photo.hasPhoto)
              ListTile(
                leading: const Icon(Icons.delete_outline),
                title: Text(s.tr('Hapus foto', 'Remove photo')),
                onTap: () => Navigator.pop(ctx, 'remove'),
              ),
          ],
        ),
      ),
    );
    if (choice == null || !context.mounted) return;

    try {
      if (choice == 'remove') {
        await photo.remove();
        return;
      }
      await photo.pick(
        choice == 'camera' ? ImageSource.camera : ImageSource.gallery,
      );
    } on PlatformException {
      if (!context.mounted) return;
      showAppNotice(
        context,
        choice == 'camera'
            ? s.tr(
                'Kamera tidak bisa dibuka. Periksa izin kamera.',
                'Cannot open the camera. Check camera permission.',
              )
            : s.tr(
                'Galeri tidak bisa dibuka. Periksa izin penyimpanan.',
                'Cannot open the gallery. Check storage permission.',
              ),
      );
    } catch (_) {
      if (!context.mounted) return;
      showAppNotice(
        context,
        s.tr('Gagal memuat foto.', 'Failed to load the photo.'),
      );
    }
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
              ListenableBuilder(
                listenable: ProfilePhotoService.instance,
                builder: (context, _) {
                  final bytes = ProfilePhotoService.instance.bytes;
                  return GestureDetector(
                    key: const Key('profile_photo_button'),
                    onTap: () => _changePhoto(context),
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: [
                        CircleAvatar(
                          radius: 44,
                          backgroundColor: lime,
                          backgroundImage:
                              bytes == null ? null : MemoryImage(bytes),
                          child: bytes == null
                              ? const Icon(Icons.person, size: 44, color: olive)
                              : null,
                        ),
                        Positioned(
                          right: -2,
                          bottom: -2,
                          child: Container(
                            padding: const EdgeInsets.all(6),
                            decoration: BoxDecoration(
                              color: palette.accent,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: palette.surface,
                                width: 2,
                              ),
                            ),
                            child: Icon(
                              Icons.photo_camera,
                              size: 15,
                              color: palette.onAccent,
                            ),
                          ),
                        ),
                      ],
                    ),
                  );
                },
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
                title: s.tr('Pengaturan Profil', 'Profile Settings'),
                subtitle: s.tr(
                  'Bahasa, mode gelap/terang, dan akun',
                  'Language, dark/light mode, and account',
                ),
                onTap: () => _pushPage(
                  context,
                  ProfileSettingsPage(user: user),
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
