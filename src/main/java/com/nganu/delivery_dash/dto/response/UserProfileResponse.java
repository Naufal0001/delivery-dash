package com.nganu.delivery_dash.dto.response;

import com.nganu.delivery_dash.entity.User;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
public class UserProfileResponse {
    private Long id;
    private String name;
    private String email;
    private boolean hasRfid;
    private String rfidUid;
    private LocalDate birthDate;
    private String gender;
    private Double weightKg;
    private Double heightCm;
    private Integer maxHr;
    private Boolean isActive;
    private LocalDateTime createdAt;

    public static UserProfileResponse from(User u) {
        return UserProfileResponse.builder()
                .id(u.getUserId())
                .name(u.getName())
                .email(u.getEmail())
                .hasRfid(u.getRfidUid() != null && !u.getRfidUid().isBlank())
                .rfidUid(u.getRfidUid())
                .birthDate(u.getBirthDate())
                .gender(u.getGender())
                .weightKg(u.getWeightKg())
                .heightCm(u.getHeightCm())
                .maxHr(u.getMaxHr())
                .isActive(u.getIsActive())
                .createdAt(u.getCreatedAt())
                .build();
    }
}
