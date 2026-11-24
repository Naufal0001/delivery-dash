package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;

@Data
public class UpdateProfileRequest {

    @NotBlank(message = "Nama wajib diisi")
    @Size(max = 100, message = "Nama maksimal 100 karakter")
    private String name;

    @Past(message = "Tanggal lahir harus di masa lalu")
    private LocalDate birthDate;

    @Pattern(regexp = "^[LP]$", message = "Gender harus 'L' atau 'P'")
    private String gender;

    @NotNull(message = "Berat badan wajib diisi")
    @DecimalMin(value = "20", message = "Berat badan minimal 20 kg")
    @DecimalMax(value = "300", message = "Berat badan maksimal 300 kg")
    private Double weightKg;

    @NotNull(message = "Tinggi badan wajib diisi")
    @DecimalMin(value = "80", message = "Tinggi badan minimal 80 cm")
    @DecimalMax(value = "250", message = "Tinggi badan maksimal 250 cm")
    private Double heightCm;
}
