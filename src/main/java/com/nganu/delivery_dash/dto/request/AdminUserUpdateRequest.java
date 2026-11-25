package com.nganu.delivery_dash.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;

/** Body untuk admin mengubah akun rider (PUT /api/admin/users/{id}). */
@Data
public class AdminUserUpdateRequest {

    @NotBlank(message = "Nama wajib diisi")
    @Size(max = 100, message = "Nama maksimal 100 karakter")
    private String name;

    @NotBlank(message = "Email wajib diisi")
    @Email(message = "Format email tidak valid")
    @Size(max = 100, message = "Email maksimal 100 karakter")
    private String email;

    /** Opsional: null / kosong berarti password tidak diubah. */
    private String password;

    @Size(max = 20, message = "RFID maksimal 20 karakter")
    private String rfidUid;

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

    /** null berarti status tidak diubah. */
    private Boolean isActive;
}
