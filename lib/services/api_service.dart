import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:delivery_dash/services/auth_service.dart';

/// Exception thrown by backend REST API calls.
class ApiException implements Exception {
  const ApiException(this.message, [this.statusCode = 0]);

  final String message;
  final int statusCode;

  @override
  String toString() => message;
}

/// Summary of a workout/cycling session returned by the backend.
class ActivitySession {
  const ActivitySession({
    required this.id,
    required this.startedAt,
    this.endedAt,
    this.durationSeconds = 0,
    this.calories = 0,
    this.avgSpeed,
    this.avgHeartRate,
    this.status = 'completed',
  });

  final int id;
  final String startedAt;
  final String? endedAt;
  final int durationSeconds;
  final double calories;
  final double? avgSpeed;
  final double? avgHeartRate;
  final String status;

  factory ActivitySession.fromJson(Map<String, dynamic> json) {
    return ActivitySession(
      id: int.tryParse('${json['id']}') ?? 0,
      startedAt: json['startedAt']?.toString() ?? json['createdAt']?.toString() ?? '',
      endedAt: json['endedAt']?.toString(),
      durationSeconds: int.tryParse('${json['durationSeconds'] ?? json['duration'] ?? 0}') ?? 0,
      calories: _toDouble(json['calories']) ?? 0,
      avgSpeed: _toDouble(json['avgSpeed'] ?? json['speed']),
      avgHeartRate: _toDouble(json['avgHeartRate'] ?? json['heartRate']),
      status: json['status']?.toString() ?? 'completed',
    );
  }
}

/// Latest IoT sensor reading snapshot.
class SensorSnapshot {
  const SensorSnapshot({
    this.heartRate,
    this.cadence,
    this.speed,
    this.weightKg,
    this.calories,
    this.mqttConnected = false,
    this.deviceConnected = false,
    this.timestamp,
    this.rawPayload,
  });

  final double? heartRate;
  final double? cadence;
  final double? speed;
  final double? weightKg;
  final double? calories;
  final bool mqttConnected;
  final bool deviceConnected;
  final String? timestamp;
  final Map<String, dynamic>? rawPayload;

  factory SensorSnapshot.fromJson(Map<String, dynamic> json) {
    return SensorSnapshot(
      heartRate: _toDouble(json['heartRate'] ?? json['bpm']),
      cadence: _toDouble(json['cadence'] ?? json['rpm']),
      speed: _toDouble(json['speed']),
      weightKg: _toDouble(json['weightKg'] ?? json['weight']),
      calories: _toDouble(json['calories']),
      mqttConnected: _toBool(json['mqttConnected']),
      deviceConnected: _toBool(json['deviceConnected']),
      timestamp: json['timestamp']?.toString() ?? json['createdAt']?.toString(),
      rawPayload: json,
    );
  }
}

/// Current state of IoT device controls and safety rules.
class DeviceControlState {
  const DeviceControlState({
    this.buzzerOn = false,
    this.automationEnabled = true,
    this.ledOn = false,
    this.mqttConnected = false,
    this.deviceConnected = false,
  });

  final bool buzzerOn;
  final bool automationEnabled;
  final bool ledOn;
  final bool mqttConnected;
  final bool deviceConnected;

  factory DeviceControlState.fromJson(Map<String, dynamic> json) {
    return DeviceControlState(
      buzzerOn: _toBool(json['buzzerOn'] ?? json['buzzer']),
      automationEnabled: _toBool(
        json['automationEnabled'] ?? json['automation'],
        fallback: true,
      ),
      ledOn: _toBool(json['ledOn'] ?? json['led']),
      mqttConnected: _toBool(json['mqttConnected']),
      deviceConnected: _toBool(json['deviceConnected']),
    );
  }

  DeviceControlState copyWith({
    bool? buzzerOn,
    bool? automationEnabled,
    bool? ledOn,
    bool? mqttConnected,
    bool? deviceConnected,
  }) {
    return DeviceControlState(
      buzzerOn: buzzerOn ?? this.buzzerOn,
      automationEnabled: automationEnabled ?? this.automationEnabled,
      ledOn: ledOn ?? this.ledOn,
      mqttConnected: mqttConnected ?? this.mqttConnected,
      deviceConnected: deviceConnected ?? this.deviceConnected,
    );
  }
}

/// Aggregated report summary returned by `/reports`.
class ReportSummary {
  const ReportSummary({
    this.avgHeartRate,
    this.avgSpeed,
    this.avgCadence,
    this.totalCalories = 0,
    this.livePercentage = 0,
    this.importPercentage = 0,
    this.importSummaryText,
  });

  final double? avgHeartRate;
  final double? avgSpeed;
  final double? avgCadence;
  final double totalCalories;
  final double livePercentage;
  final double importPercentage;
  final String? importSummaryText;

  factory ReportSummary.fromJson(Map<String, dynamic> json) {
    return ReportSummary(
      avgHeartRate: _toDouble(json['avgHeartRate']),
      avgSpeed: _toDouble(json['avgSpeed']),
      avgCadence: _toDouble(json['avgCadence']),
      totalCalories: _toDouble(json['totalCalories']) ?? 0,
      livePercentage: _toDouble(json['livePercentage']) ?? 0,
      importPercentage: _toDouble(json['importPercentage']) ?? 0,
      importSummaryText: json['importSummary']?.toString(),
    );
  }
}

/// Aggregated overview metrics for the Admin Dashboard.
class AdminOverview {
  const AdminOverview({
    this.totalUsers = 0,
    this.activeSessions = 0,
    this.rfidCards = 0,
    this.systemLogsCount = 0,
    this.recentLogs = const [],
  });

  final int totalUsers;
  final int activeSessions;
  final int rfidCards;
  final int systemLogsCount;
  final List<String> recentLogs;

  factory AdminOverview.fromJson(Map<String, dynamic> json) {
    final logsRaw = json['recentLogs'] ?? json['logs'];
    final logs = logsRaw is List
        ? logsRaw.map((e) => e.toString()).toList()
        : const <String>[];

    return AdminOverview(
      totalUsers: int.tryParse('${json['totalUsers'] ?? 0}') ?? 0,
      activeSessions: int.tryParse('${json['activeSessions'] ?? 0}') ?? 0,
      rfidCards: int.tryParse('${json['rfidCards'] ?? 0}') ?? 0,
      systemLogsCount: int.tryParse('${json['systemLogsCount'] ?? logs.length}') ?? 0,
      recentLogs: logs,
    );
  }
}

/// REST client for all DeliveryDash backend endpoints beyond authentication.
class ApiService {
  ApiService._();

  static Future<dynamic> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    try {
      final baseUrl = await AuthService.getEffectiveBaseUrl();
      final headers = await AuthService.getAuthHeaders();
      final uri = Uri.parse('$baseUrl$path');

      late http.Response response;
      const timeout = Duration(seconds: 12);

      switch (method) {
        case 'GET':
          response = await AuthService.httpClient
              .get(uri, headers: headers)
              .timeout(timeout);
        case 'POST':
          response = await AuthService.httpClient
              .post(uri, headers: headers, body: jsonEncode(body ?? {}))
              .timeout(timeout);
        case 'PUT':
          response = await AuthService.httpClient
              .put(uri, headers: headers, body: jsonEncode(body ?? {}))
              .timeout(timeout);
        default:
          throw ApiException('Metode HTTP tidak didukung: $method');
      }

      dynamic decoded;
      if (response.body.isNotEmpty) {
        try {
          decoded = jsonDecode(response.body);
        } catch (_) {
          decoded = response.body;
        }
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final msg = decoded is Map<String, dynamic>
            ? decoded['message']?.toString()
            : null;
        throw ApiException(
          msg ?? 'Permintaan gagal (${response.statusCode})',
          response.statusCode,
        );
      }

      return decoded;
    } on SocketException {
      throw const ApiException(
        'Tidak dapat terhubung ke server backend. Periksa koneksi dan URL API.',
      );
    } on TimeoutException {
      throw const ApiException('Koneksi ke server mengalami timeout.');
    } on http.ClientException catch (e) {
      throw ApiException('Kesalahan jaringan: ${e.message}');
    }
  }

  static Map<String, dynamic> _unwrapMap(dynamic data) {
    if (data is Map<String, dynamic>) {
      if (data['data'] is Map<String, dynamic>) {
        return data['data'] as Map<String, dynamic>;
      }
      return data;
    }
    return const {};
  }

  static List<Map<String, dynamic>> _unwrapList(dynamic data) {
    final dynamic rawList;
    if (data is List) {
      rawList = data;
    } else if (data is Map<String, dynamic>) {
      rawList = data['data'] ?? data['sessions'] ?? data['items'] ?? const [];
    } else {
      rawList = const [];
    }
    if (rawList is! List) return const [];
    return rawList.whereType<Map<String, dynamic>>().toList();
  }

  // --- Workout & Activity Sessions ---

  static Future<List<ActivitySession>> fetchSessions({String period = 'all'}) async {
    final query = period == 'all' ? '' : '?period=$period';
    final data = await _request('GET', '/sessions$query');
    return _unwrapList(data).map(ActivitySession.fromJson).toList();
  }

  static Future<ActivitySession?> startSession() async {
    final data = await _request('POST', '/sessions/start');
    final map = _unwrapMap(data);
    return map.isEmpty ? null : ActivitySession.fromJson(map);
  }

  static Future<ActivitySession?> stopSession({int? sessionId}) async {
    final path = sessionId != null ? '/sessions/$sessionId/stop' : '/sessions/stop';
    final data = await _request('POST', path);
    final map = _unwrapMap(data);
    return map.isEmpty ? null : ActivitySession.fromJson(map);
  }

  // --- Sensors ---

  static Future<SensorSnapshot> fetchLatestSensors() async {
    final data = await _request('GET', '/sensors/latest');
    return SensorSnapshot.fromJson(_unwrapMap(data));
  }

  // --- IoT Control & Control Room ---

  static Future<DeviceControlState> fetchControlStatus() async {
    final data = await _request('GET', '/control/status');
    return DeviceControlState.fromJson(_unwrapMap(data));
  }

  static Future<void> setBuzzer(bool enabled) async {
    await _request('POST', '/control/buzzer', body: {'state': enabled});
  }

  static Future<void> setAutomation(bool enabled) async {
    await _request('POST', '/control/automation', body: {'enabled': enabled});
  }

  static Future<void> setLed(bool enabled) async {
    await _request('POST', '/control/led', body: {'state': enabled});
  }

  static Future<String> pingDevice() async {
    final data = await _request('POST', '/control/ping');
    final map = _unwrapMap(data);
    return map['message']?.toString() ?? 'Ping perangkat berhasil dikirim.';
  }

  // --- Reports ---

  static Future<ReportSummary> fetchReportSummary({String period = '7d'}) async {
    final data = await _request('GET', '/reports?period=$period');
    return ReportSummary.fromJson(_unwrapMap(data));
  }

  static Future<String> exportReport({String period = '7d'}) async {
    final data = await _request('GET', '/reports/export?period=$period');
    if (data is Map<String, dynamic> && data['message'] != null) {
      return data['message'].toString();
    }
    return 'Data laporan ($period) berhasil diunduh dari server.';
  }

  // --- Admin ---

  static Future<AdminOverview> fetchAdminOverview() async {
    final data = await _request('GET', '/admin/overview');
    return AdminOverview.fromJson(_unwrapMap(data));
  }

  static Future<String> registerRfidCard(String uid) async {
    final data = await _request('POST', '/admin/rfid', body: {'uid': uid.trim()});
    final map = _unwrapMap(data);
    return map['message']?.toString() ?? 'Kartu RFID "$uid" berhasil didaftarkan.';
  }

  static Future<String> endAllActiveSessions() async {
    final data = await _request('POST', '/admin/sessions/end-all');
    final map = _unwrapMap(data);
    return map['message']?.toString() ?? 'Semua sesi aktif berhasil diakhiri.';
  }
}

double? _toDouble(dynamic value) {
  if (value == null) return null;
  if (value is num) return value.toDouble();
  return double.tryParse(value.toString());
}

bool _toBool(dynamic value, {bool fallback = false}) {
  if (value is bool) return value;
  if (value is num) return value != 0;
  if (value is String) {
    final lower = value.trim().toLowerCase();
    if (lower == 'true' || lower == '1' || lower == 'on' || lower == 'connected') {
      return true;
    }
    if (lower == 'false' || lower == '0' || lower == 'off' || lower == 'disconnected') {
      return false;
    }
  }
  return fallback;
}
