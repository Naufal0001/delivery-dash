package com.nganu.delivery_dash.dto.response;

import com.nganu.delivery_dash.service.RfidScanService;
import lombok.Builder;
import lombok.Data;

/** Respons scan untuk halaman login. UID sengaja tidak dikirim. */
@Data
@Builder
public class RfidScanResponse {

    private long scanId;
    private String scannedAt;

    public static RfidScanResponse from(RfidScanService.Scan scan) {
        return RfidScanResponse.builder()
                .scanId(scan.scanId())
                .scannedAt(scan.scannedAt().toString())
                .build();
    }
}
