package com.nganu.delivery_dash.dto.response;

import com.nganu.delivery_dash.service.RfidScanService;
import lombok.Builder;
import lombok.Data;

/** Respons scan untuk admin; UID lengkap diperlukan saat mendaftarkan kartu. */
@Data
@Builder
public class RfidScanWithUidResponse {

    private long scanId;
    private String rfidUid;
    private String scannedAt;
    private boolean claimed;

    public static RfidScanWithUidResponse from(RfidScanService.Scan scan) {
        return RfidScanWithUidResponse.builder()
                .scanId(scan.scanId())
                .rfidUid(scan.uid())
                .scannedAt(scan.scannedAt().toString())
                .claimed(scan.claimed())
                .build();
    }
}
