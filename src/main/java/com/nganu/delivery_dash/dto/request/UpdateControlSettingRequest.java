package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class UpdateControlSettingRequest {

    @NotBlank(message = "Mode otomatisasi wajib diisi")
    private String automationMode; // AUTO | MANUAL

    @NotNull(message = "Ambang batas BPM wajib diisi")
    @Min(value = 60, message = "Ambang batas BPM minimal 60")
    @Max(value = 240, message = "Ambang batas BPM maksimal 240")
    private Integer bpmThreshold;

    @NotNull(message = "useUserMaxHr wajib diisi")
    private Boolean useUserMaxHr;

    @NotNull(message = "autoOffBelowThreshold wajib diisi")
    private Boolean autoOffBelowThreshold;

    @NotNull(message = "Batas berat maksimal wajib diisi")
    @Min(value = 20, message = "Batas berat minimal 20 kg")
    @Max(value = 300, message = "Batas berat maksimal 300 kg")
    private Double maxWeightKg;
}
