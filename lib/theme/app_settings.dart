import 'package:flutter/material.dart';

/// Supported UI languages for DeliveryDash.
enum AppLanguage { id, en }

/// Observable controller holding the active language and theme mode.
class AppSettingsController extends ChangeNotifier {
  AppSettingsController([
    this._language = AppLanguage.id,
    this._themeMode = ThemeMode.light,
  ]);

  AppLanguage _language;
  ThemeMode _themeMode;

  AppLanguage get language => _language;
  ThemeMode get themeMode => _themeMode;
  bool get isDark => _themeMode == ThemeMode.dark;
  bool get isEnglish => _language == AppLanguage.en;

  void toggleLanguage() {
    _language = _language == AppLanguage.id ? AppLanguage.en : AppLanguage.id;
    notifyListeners();
  }

  void toggleTheme() {
    _themeMode = _themeMode == ThemeMode.light
        ? ThemeMode.dark
        : ThemeMode.light;
    notifyListeners();
  }
}

/// Inherited scope exposing [AppSettingsController] down the widget tree.
class AppSettingsScope extends InheritedNotifier<AppSettingsController> {
  const AppSettingsScope({
    super.key,
    required AppSettingsController controller,
    required super.child,
  }) : super(notifier: controller);

  static AppSettingsController of(BuildContext context) {
    final scope = context
        .dependOnInheritedWidgetOfExactType<AppSettingsScope>();
    assert(scope != null, 'AppSettingsScope not found in widget tree');
    return scope!.notifier!;
  }

  static AppSettingsController? maybeOf(BuildContext context) {
    return context
        .dependOnInheritedWidgetOfExactType<AppSettingsScope>()
        ?.notifier;
  }
}
