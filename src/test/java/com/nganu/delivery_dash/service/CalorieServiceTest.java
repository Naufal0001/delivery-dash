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
        double kcal = calories.estimate(user("L", 25, 70), 70.0, 140.0, 70.0, 1800);
        assertThat(kcal).isCloseTo(374.2, within(1.0));
    }

    @Test
    void keytelFormulaForFemale() {
        // (-20.4022 + 0.4472*140 - 0.1263*55 + 0.074*25) / 4.184 = 8.87 kcal/menit -> 30 menit
        double kcal = calories.estimate(user("P", 25, 55), 55.0, 140.0, 70.0, 1800);
        assertThat(kcal).isCloseTo(266.2, within(1.0));
    }

    @Test
    void fallsBackToMetWhenHeartRateMissingOrTooLow() {
        // MET 6.8 (RPM 70-89) x 70 kg x 0.5 jam = 238
        assertThat(calories.estimate(user("L", 25, 70), 70.0, null, 75.0, 1800)).isEqualTo(238.0);
        assertThat(calories.estimate(user("L", 25, 70), 70.0, 60.0, 75.0, 1800)).isEqualTo(238.0);
    }

    @Test
    void zeroDurationGivesZero() {
        assertThat(calories.estimate(user("L", 25, 70), 70.0, 140.0, 70.0, 0)).isZero();
    }
}
