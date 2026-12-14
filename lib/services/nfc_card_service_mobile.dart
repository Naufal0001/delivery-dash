import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:nfc_manager/nfc_manager.dart';
import 'package:nfc_manager/nfc_manager_android.dart';

import 'package:delivery_dash/services/nfc_status.dart';

/// Membaca UID kartu RFID/NFC (13.56 MHz, mis. MIFARE) yang ditempelkan ke HP.
///
/// Dipakai halaman login: begitu kartu ditempel, UID dikirim lewat [onCard]
/// dan halaman langsung login — tanpa perlu memilih mode "RFID" dulu.
class NfcCardService {
  NfcCardService._();

  static bool _listening = false;
  static String? _lastUid;
  static DateTime _lastAt = DateTime.fromMillisecondsSinceEpoch(0);

  static bool get _platformSupported {
    if (kIsWeb) return false;
    if (Platform.environment.containsKey('FLUTTER_TEST')) return false;
    return Platform.isAndroid;
  }

  /// Status NFC pada perangkat saat ini.
  static Future<NfcStatus> status() async {
    if (!_platformSupported) return NfcStatus.unsupported;
    try {
      final availability = await NfcManager.instance.checkAvailability();
      if (availability == NfcAvailability.enabled) return NfcStatus.available;
      if (availability == NfcAvailability.disabled) return NfcStatus.disabled;
      return NfcStatus.unsupported;
    } on MissingPluginException {
      return NfcStatus.unsupported;
    } catch (_) {
      return NfcStatus.unsupported;
    }
  }

  /// Mulai mendengarkan kartu. Aman dipanggil berulang.
  /// Mengembalikan status NFC agar UI bisa menampilkan petunjuk yang sesuai.
  static Future<NfcStatus> startListening(
    void Function(String uid) onCard,
  ) async {
    final current = await status();
    if (current != NfcStatus.available) return current;
    if (_listening) return current;

    try {
      await NfcManager.instance.startSession(
        pollingOptions: {NfcPollingOption.iso14443},
        onDiscovered: (NfcTag tag) async {
          final id = NfcTagAndroid.from(tag)?.id;
          if (id == null || id.isEmpty) return;
          final uid = _toHex(id);

          // Kartu yang masih menempel bisa terbaca berkali-kali: abaikan
          // pembacaan yang sama dalam 2 detik.
          final now = DateTime.now();
          if (uid == _lastUid && now.difference(_lastAt).inSeconds < 2) return;
          _lastUid = uid;
          _lastAt = now;

          onCard(uid);
        },
      );
      _listening = true;
    } catch (_) {
      _listening = false;
      return NfcStatus.unsupported;
    }
    return NfcStatus.available;
  }

  static Future<void> stopListening() async {
    if (!_listening) return;
    _listening = false;
    try {
      await NfcManager.instance.stopSession();
    } catch (_) {
      // Sesi sudah berakhir (mis. aplikasi ke background) — abaikan.
    }
  }

  /// "A1B2C3D4" — huruf besar, tanpa pemisah (sama dengan format UID di admin).
  static String _toHex(Uint8List bytes) => bytes
      .map((b) => b.toRadixString(16).padLeft(2, '0'))
      .join()
      .toUpperCase();
}
