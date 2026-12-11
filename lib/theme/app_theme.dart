import 'package:flutter/material.dart';

/// Core color palette for the DeliveryDash application.
class AppColors {
  AppColors._();

  static const Color olive = Color(0xFF30390D);
  static const Color lime = Color(0xFFDCE7A2);
  static const Color pageBg = Color(0xFFF5F6F2);
  static const Color ink = Color(0xFF20251A);
  static const Color muted = Color(0xFF7B8173);
  static const Color line = Color(0xFFE8EADF);
  static const Color softRed = Color(0xFFB42318);
  static const Color amber = Color(0xFFD97706);

  // Dark palette counterparts
  static const Color darkBg = Color(0xFF11140E);
  static const Color darkSurface = Color(0xFF1A1F15);
  static const Color darkInput = Color(0xFF22281C);
  static const Color darkInk = Color(0xFFF1F4EA);
  static const Color darkMuted = Color(0xFFA2AA96);
  static const Color darkLine = Color(0xFF2D3525);
  static const Color darkBannerBg = Color(0xFF252D1B);
  static const Color darkRed = Color(0xFFF87171);
}

const Color olive = AppColors.olive;
const Color lime = AppColors.lime;
const Color pageBg = AppColors.pageBg;
const Color ink = AppColors.ink;
const Color muted = AppColors.muted;
const Color line = AppColors.line;
const Color softRed = AppColors.softRed;
const Color amber = AppColors.amber;

/// Theme-aware semantic colors resolved from the active [ThemeData.brightness].
class AppPalette {
  const AppPalette({
    required this.isDark,
    required this.pageBg,
    required this.surface,
    required this.ink,
    required this.muted,
    required this.line,
    required this.accent,
    required this.onAccent,
    required this.bannerBg,
    required this.bannerFg,
    required this.chartSurface,
    required this.danger,
  });

  final bool isDark;
  final Color pageBg;
  final Color surface;
  final Color ink;
  final Color muted;
  final Color line;
  final Color accent;
  final Color onAccent;
  final Color bannerBg;
  final Color bannerFg;
  final Color chartSurface;
  final Color danger;

  static AppPalette of(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    if (isDark) {
      return const AppPalette(
        isDark: true,
        pageBg: AppColors.darkBg,
        surface: AppColors.darkSurface,
        ink: AppColors.darkInk,
        muted: AppColors.darkMuted,
        line: AppColors.darkLine,
        accent: lime,
        onAccent: olive,
        bannerBg: AppColors.darkBannerBg,
        bannerFg: lime,
        chartSurface: Color(0xFF141810),
        danger: AppColors.darkRed,
      );
    }
    return const AppPalette(
      isDark: false,
      pageBg: AppColors.pageBg,
      surface: Colors.white,
      ink: AppColors.ink,
      muted: AppColors.muted,
      line: AppColors.line,
      accent: olive,
      onAccent: Colors.white,
      bannerBg: Color(0xFFEEF2DF),
      bannerFg: olive,
      chartSurface: Color(0xFFF7F8F3),
      danger: softRed,
    );
  }
}

/// Shared Light Material theme configuration for DeliveryDash.
ThemeData buildAppTheme() {
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    scaffoldBackgroundColor: pageBg,
    colorScheme: ColorScheme.fromSeed(
      seedColor: olive,
      brightness: Brightness.light,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      foregroundColor: ink,
      elevation: 0,
      centerTitle: false,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFFFBFCF9),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 14,
        vertical: 13,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: line),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: olive, width: 1.5),
      ),
    ),
  );
}

/// Shared Dark Material theme configuration for DeliveryDash.
ThemeData buildDarkAppTheme() {
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: AppColors.darkBg,
    colorScheme: ColorScheme.fromSeed(
      seedColor: lime,
      brightness: Brightness.dark,
      surface: AppColors.darkSurface,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.darkSurface,
      foregroundColor: AppColors.darkInk,
      elevation: 0,
      centerTitle: false,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.darkInput,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 14,
        vertical: 13,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.darkLine),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.darkLine),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: lime, width: 1.5),
      ),
    ),
  );
}
