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
}

const Color olive = AppColors.olive;
const Color lime = AppColors.lime;
const Color pageBg = AppColors.pageBg;
const Color ink = AppColors.ink;
const Color muted = AppColors.muted;
const Color line = AppColors.line;
const Color softRed = AppColors.softRed;
const Color amber = AppColors.amber;

/// Shared Material theme configuration for DeliveryDash.
ThemeData buildAppTheme() {
  return ThemeData(
    useMaterial3: true,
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
