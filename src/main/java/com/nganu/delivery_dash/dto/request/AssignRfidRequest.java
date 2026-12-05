package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AssignRfidRequest {

    @NotBlank(message = "rfidUid tidak boleh kosong")
    @Size(max = 20, message = "rfidUid maksimal 20 karakter")
    private String rfidUid;
}
