package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.User;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class CalorieServiceTest {

    private final CalorieService calories = new CalorieService();

    private static User user(String gender, int age, double weight) {
        return User.builder().gender(gender).weightKg(weight)
                .birthDate(LocalDate.now().minusYears(age).minusDays(1)).build();
    }

    @Test
    void keytelFormulaForMale() {
        // (-55.0969 + 0.6309*140 + 0.1988*70 + 0.2017*25) / 4.184 = 12.47 kcal/menit -> 30 menit
        double kcal = calories.rate(user("L", 25, 70), 70.0, 140, 100.0).kcalPerMinute() * 30;
        assertThat(kcal).isCloseTo(374.2, within(1.0));
    }

    @Test
    void keytelFormulaForFemale() {
        // (-20.4022 + 0.4472*140 - 0.1263*55 + 0.074*25) / 4.184 = 8.87 kcal/menit -> 30 menit
        double kcal = calories.rate(user("P", 25, 55), 55.0, 140, 100.0).kcalPerMinute() * 30;
        assertThat(kcal).isCloseTo(266.2, within(1.0));
    }

    @Test
    void onlyUsesKeytelWithValidPulseAndProfile() {
        User rider = user("L", 25, 70);
        assertThat(calories.rate(rider, null, 140, 100.0).method()).isEqualTo("NO_PROFILE");
        for (int bpm : new int[]{90, 140, 200}) {
            assertThat(calories.rate(rider, rider.getWeightKg(), bpm, 100.0).method()).isEqualTo("KEYTEL");
        }
        for (int bpm : new int[]{0, 89, 201}) {
            assertThat(calories.rate(rider, rider.getWeightKg(), bpm, 1500.0).kcalPerMinute()).isNull();
        }
        assertThat(calories.rate(rider, rider.getWeightKg(), null, 100.0).method()).isEqualTo("NO_BPM");
        assertThat(calories.rate(null, 70.0, 140, 100.0).method()).isEqualTo("NO_PROFILE");
        assertThat(calories.keytel(user("P", 30, 250), 250.0, 90).kcalPerMinute()).isNull();
    }

    @Test
    void usesRawRollerRpmThresholdWithoutScalingTheRate() {
        User rider = user("L", 25, 70);
        var below = calories.rate(rider, rider.getWeightKg(), 140, 99.99);
        assertThat(below.method()).isEqualTo("PAUSED");
        assertThat(below.kcalPerMinute()).isZero();
        var atThreshold = calories.rate(rider, rider.getWeightKg(), 140, 100.0);
        assertThat(atThreshold.method()).isEqualTo("KEYTEL");
        assertThat(atThreshold).isEqualTo(calories.rate(rider, rider.getWeightKg(), 140, 1500.0));
    }

    @Test
    void distinguishesStoppedFromMissingData() {
        assertThat(calories.rate(null, 70.0, 140, 0.0).kcalPerMinute()).isZero();
        assertThat(calories.rate(null, 70.0, 140, null).kcalPerMinute()).isNull();
        assertThat(calories.rate(null, null, 140, 2000.0).kcalPerMinute()).isNull();
    }
}
