// Pintu masuk NFC: Web memakai stub, platform lain memakai implementasi mobile
// (yang tetap memeriksa Platform.isAndroid sebelum memanggil plugin).
export 'package:delivery_dash/services/nfc_status.dart';
export 'package:delivery_dash/services/nfc_card_service_stub.dart'
    if (dart.library.io) 'package:delivery_dash/services/nfc_card_service_mobile.dart';
