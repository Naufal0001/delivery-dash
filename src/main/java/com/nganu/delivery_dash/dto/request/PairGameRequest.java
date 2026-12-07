package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PairGameRequest {

    @NotBlank(message = "Kode pairing wajib diisi")
    private String code;

    // Opsional: identitas perangkat game untuk log/diagnostik.
    private String deviceId;
}
