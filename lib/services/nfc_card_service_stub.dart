import 'package:delivery_dash/services/nfc_status.dart';

/// Versi tanpa NFC untuk Web/platform tanpa dart:io. API sama dengan versi mobile.
class NfcCardService {
  NfcCardService._();

  static Future<NfcStatus> status() async => NfcStatus.unsupported;

  static Future<NfcStatus> startListening(
    void Function(String uid) onCard,
  ) async => NfcStatus.unsupported;

  static Future<void> stopListening() async {}
}
