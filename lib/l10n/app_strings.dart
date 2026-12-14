import 'package:flutter/widgets.dart';
import 'package:delivery_dash/theme/app_settings.dart';

/// Lightweight bilingual helper (Indonesian / English) for DeliveryDash.
class AppStrings {
  const AppStrings._(this.isEn);

  final bool isEn;

  static AppStrings of(BuildContext context) {
    final controller = AppSettingsScope.maybeOf(context);
    return AppStrings._(controller?.isEnglish ?? false);
  }

  String tr(String id, String en) => isEn ? en : id;

  // Navigation
  String get navHome => tr('Home', 'Home');
  String get navActivity => tr('Aktivitas', 'Activity');
  String get navSensors => tr('Sensor', 'Sensors');
  String get navCalculator => tr('Kalkulator', 'Calculator');
  String get navProfile => tr('Profil', 'Profile');

  // App bar & status
  String get appSubtitle =>
      tr('Monitor aktivitas bersepeda', 'Bicycle activity monitor');
  String get preview => tr('Pratinjau', 'Preview');
  String get connected => tr('Terhubung', 'Connected');
  String get toggleLanguageTooltip =>
      tr('Ganti bahasa (ID/EN)', 'Switch language (ID/EN)');
  String get toggleThemeTooltip =>
      tr('Ganti tema (Terang/Gelap)', 'Switch theme (Light/Dark)');

  String get profileTooltip => tr('Profil', 'Profile');
  String get profileSettingsTooltip =>
      tr('Pengaturan profil', 'Profile settings');

  // Login (NFC)
  String get nfcReadyTitle => tr('Tempelkan kartu untuk masuk', 'Tap your card to log in');
  String get nfcReadyBody => tr(
    'Tempelkan kartu RFID ke bagian belakang HP — login otomatis.',
    'Hold your RFID card to the back of your phone — it logs in automatically.',
  );
  String get nfcVerifying => tr('Memverifikasi kartu...', 'Verifying card...');
  String get nfcDisabledBody => tr(
    'NFC di HP sedang mati. Aktifkan NFC di pengaturan untuk login dengan kartu.',
    'NFC is turned off. Enable NFC in settings to log in with your card.',
  );
  String get nfcUnsupportedBody => tr(
    'HP ini tidak mendukung NFC. Gunakan email & password.',
    'This phone has no NFC. Use email & password.',
  );
  String get nfcRecheck => tr('Cek ulang', 'Check again');
  String get orUseEmail => tr('atau masuk dengan email', 'or log in with email');

  // Dashboard
  String get dashboardTitle => 'Dashboard';
  String get dashboardSubtitle => tr(
    'Aktivitas bersepeda Anda dalam satu tempat.',
    'Your cycling activity, all in one place.',
  );
  String get activityStats => tr('Statistik Aktivitas', 'Activity Statistics');
  String get weight => tr('Berat', 'Weight');
  String get speed => tr('Kecepatan', 'Speed');
  String get heartRate => tr('Detak Jantung', 'Heart Rate');
  String get calories => tr('Kalori', 'Calories');
  String get heartRateChartTitle =>
      tr('Grafik Detak Jantung', 'Heart Rate Chart');
  String get caloriesChartTitle =>
      tr('Grafik Kalori Terbakar', 'Calories Burned Chart');
  String get workoutSession => tr('Sesi Workout', 'Workout Session');
  String get workoutSubtitle => tr(
    'Mulai sesi untuk memantau aktivitas secara langsung.',
    'Start a session to monitor your activity live.',
  );
  String get sessionActive => tr('SESI AKTIF', 'SESSION ACTIVE');
  String get readyToRide => tr('SIAP BERSEPEDA', 'READY TO RIDE');
  String get startWorkout => tr('Mulai workout', 'Start workout');
  String get endSession => tr('Akhiri sesi', 'End session');
  String get processing => tr('Memproses...', 'Processing...');
  String get recentActivity => tr('Aktivitas Terbaru', 'Recent Activity');
  String get noActivityYet => tr(
    'Belum ada aktivitas yang ditampilkan.',
    'No recent activity to display yet.',
  );
}
