package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class RfidClaimRequest {

    @NotNull(message = "scanId wajib diisi")
    @Min(value = 1, message = "scanId tidak valid")
    private Long scanId;
}
