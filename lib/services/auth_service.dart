import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'package:delivery_dash/models/auth_user.dart';

class AuthException implements Exception {
  final String message;
  final int statusCode;

  AuthException(this.message, this.statusCode);

  @override
  String toString() => message;
}

class AuthService {
  // Android Emulator mengakses komputer host melalui 10.0.2.2.
  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://192.168.1.6:8080/api',
  );

  static const FlutterSecureStorage _storage = FlutterSecureStorage();

  static const String _authStorageKey = 'deliverydash.auth_user';
  static const String _baseUrlStorageKey = 'deliverydash.api_base_url';

  /// Shared HTTP client used by [AuthService] and API services.
  static http.Client httpClient = http.Client();

  static final Map<String, String> _testStorage = {};

  static bool get _useMemoryStorage =>
      !kIsWeb && Platform.environment.containsKey('FLUTTER_TEST');

  static Future<String?> _readStorage(String key) async {
    if (_useMemoryStorage) {
      return _testStorage[key];
    }
    try {
      return await _storage.read(key: key);
    } on MissingPluginException {
      return null;
    } catch (_) {
      return null;
    }
  }

  static Future<void> _writeStorage(String key, String value) async {
    if (_useMemoryStorage) {
      _testStorage[key] = value;
      return;
    }
    try {
      await _storage.write(key: key, value: value);
    } on MissingPluginException {
      // Ignore in test environments without platform channels.
    }
  }

  static Future<void> _deleteStorage(String key) async {
    if (_useMemoryStorage) {
      _testStorage.remove(key);
      return;
    }
    try {
      await _storage.delete(key: key);
    } on MissingPluginException {
      // Ignore in test environments without platform channels.
    }
  }

  /// Returns the effective backend API base URL (runtime override or default).
  static Future<String> getEffectiveBaseUrl() async {
    final saved = await _readStorage(_baseUrlStorageKey);
    if (saved != null && saved.trim().isNotEmpty) {
      return _normalizeBaseUrl(saved);
    }

    if (const bool.hasEnvironment('API_BASE_URL')) {
      return _normalizeBaseUrl(baseUrl);
    }

    if (!kIsWeb &&
        (Platform.isWindows ||
            Platform.isLinux ||
            Platform.isMacOS ||
            Platform.isIOS)) {
      return 'http://localhost:8080/api';
    }
    return _normalizeBaseUrl(baseUrl);
  }

  /// Persists or clears a runtime backend API base URL override.
  static Future<void> setCustomBaseUrl(String? url) async {
    if (url == null || url.trim().isEmpty) {
      await _deleteStorage(_baseUrlStorageKey);
    } else {
      await _writeStorage(_baseUrlStorageKey, _normalizeBaseUrl(url));
    }
  }

  static String _normalizeBaseUrl(String raw) {
    var trimmed = raw.trim();
    while (trimmed.endsWith('/')) {
      trimmed = trimmed.substring(0, trimmed.length - 1);
    }
    return trimmed;
  }

  /// Checks whether the configured backend server responds over HTTP.
  static Future<bool> checkServerReachable() async {
    try {
      final url = await getEffectiveBaseUrl();
      final response = await httpClient
          .get(
            Uri.parse('$url/health'),
            headers: {'Accept': 'application/json'},
          )
          .timeout(const Duration(seconds: 5));
      return response.statusCode < 500;
    } catch (_) {
      return false;
    }
  }

  // Login email dan password.
  static Future<AuthUser> loginManual({
    required String email,
    required String password,
  }) async {
    return _authenticate(
      endpoint: '/auth/login',
      payload: {'email': email.trim(), 'password': password},
      fallbackError: 'Login gagal',
    );
  }

  // Registrasi akun baru.
  static Future<AuthUser> register({
    required String name,
    required String email,
    required String password,
  }) async {
    return _authenticate(
      endpoint: '/auth/register',
      payload: {
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
      },
      fallbackError: 'Registrasi gagal',
    );
  }

  // Login menggunakan UID kartu RFID.
  static Future<AuthUser> loginRfid({required String rfidUid}) async {
    return _authenticate(
      endpoint: '/auth/rfid',
      payload: {'rfidUid': rfidUid.trim(), 'uid': rfidUid.trim()},
      fallbackError: 'Login RFID gagal',
    );
  }

  static Future<AuthUser> _authenticate({
    required String endpoint,
    required Map<String, dynamic> payload,
    required String fallbackError,
  }) async {
    try {
      final url = await getEffectiveBaseUrl();
      final response = await httpClient
          .post(
            Uri.parse('$url$endpoint'),
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 15));

      final dynamic decoded;

      try {
        decoded = response.body.isNotEmpty ? jsonDecode(response.body) : null;
      } catch (_) {
        throw AuthException('Respons server tidak valid.', response.statusCode);
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final message = decoded is Map<String, dynamic>
            ? decoded['message']?.toString()
            : null;

        throw AuthException(
          message ?? '$fallbackError (${response.statusCode})',
          response.statusCode,
        );
      }

      if (decoded is! Map<String, dynamic>) {
        throw AuthException(
          'Format respons autentikasi tidak sesuai.',
          response.statusCode,
        );
      }

      final Map<String, dynamic> userJson = decoded['user'] is Map<String, dynamic>
          ? {
              ...decoded['user'] as Map<String, dynamic>,
              if (decoded['token'] != null) 'token': decoded['token'],
              if (decoded['message'] != null) 'message': decoded['message'],
            }
          : decoded;

      final user = AuthUser.fromJson(userJson);

      if (user.token.isEmpty) {
        throw AuthException(
          'Token autentikasi tidak ditemukan.',
          response.statusCode,
        );
      }

      // Simpan data akun dan token secara aman.
      await saveAuthUser(user);

      return user;
    } on SocketException {
      throw AuthException(
        'Tidak dapat terhubung ke server backend. Periksa koneksi dan alamat API.',
        0,
      );
    } on TimeoutException {
      throw AuthException('Koneksi ke server mengalami timeout.', 0);
    } on http.ClientException catch (e) {
      throw AuthException(
        'Gagal menghubungi server backend: ${e.message}',
        0,
      );
    }
  }

  // Menyimpan data user setelah login.
  static Future<void> saveAuthUser(AuthUser user) async {
    await _writeStorage(_authStorageKey, jsonEncode(user.toJson()));
  }

  // Mengambil data user yang tersimpan.
  static Future<AuthUser?> getSavedAuthUser() async {
    final raw = await _readStorage(_authStorageKey);
    if (raw == null) return null;

    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) {
        return null;
      }

      final user = AuthUser.fromJson(decoded);
      return user.token.isNotEmpty ? user : null;
    } catch (_) {
      return null;
    }
  }

  // Mengambil token untuk request API berikutnya.
  static Future<String?> getToken() async {
    final user = await getSavedAuthUser();
    return user?.token;
  }

  // Header untuk request yang membutuhkan autentikasi.
  static Future<Map<String, String>> getAuthHeaders() async {
    final token = await getToken();

    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  // Penyimpanan aman generik (dipakai mis. untuk foto profil).
  static Future<String?> readSecureValue(String key) => _readStorage(key);
  static Future<void> writeSecureValue(String key, String value) =>
      _writeStorage(key, value);
  static Future<void> deleteSecureValue(String key) => _deleteStorage(key);

  // Logout dan hapus data autentikasi.
  static Future<void> logout() async {
    await _deleteStorage(_authStorageKey);
  }
}
