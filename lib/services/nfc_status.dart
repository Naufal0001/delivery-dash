enum NfcStatus {
  /// NFC menyala dan siap membaca kartu.
  available,

  /// HP punya NFC tetapi sedang dimatikan di pengaturan.
  disabled,

  /// HP/platform tidak mendukung NFC (Web, Windows, iOS, dll).
  unsupported,
}
