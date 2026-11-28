package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class BuzzerCommandRequest {

    @NotBlank(message = "Perintah buzzer wajib diisi (ON atau OFF)")
    private String command;

    private String reason;
}
