package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.User;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.Period;

/** Estimasi energi per menit berdasarkan Keytel (2005). */
@Service
public class CalorieService {

    public record Rate(String method, Double kcalPerMinute) {}
    private static final double MIN_ROLLER_RPM = 100.0;
    private static final int MIN_RELIABLE_HR = 90;
    private static final int MAX_RELIABLE_HR = 200;

    static boolean activeRoller(double rpm) {
        return Double.isFinite(rpm) && rpm >= MIN_ROLLER_RPM;
    }

    public static boolean validBpm(int bpm) {
        return bpm >= MIN_RELIABLE_HR && bpm <= MAX_RELIABLE_HR;
    }

    public Rate rate(User user, Double weightKg, Integer bpm, Double rpm) {
        if (rpm == null || !Double.isFinite(rpm) || rpm < 0) return new Rate("UNAVAILABLE", null);
        if (!activeRoller(rpm)) return new Rate("PAUSED", 0.0);
        return keytel(user, weightKg, bpm);
    }

    public Rate keytel(User user, Double weight, Integer bpm) {
        Integer age = user == null ? null : ageOf(user.getBirthDate());
        String gender = user == null ? null : user.getGender();

        if (weight == null || !Double.isFinite(weight) || weight <= 0 || age == null || gender == null) {
            return new Rate("NO_PROFILE", null);
        }
        if (bpm == null) return new Rate("NO_BPM", null);
        if (!validBpm(bpm)) return new Rate("INVALID_BPM", null);

        double perMinute;
        if ("L".equalsIgnoreCase(gender) || "M".equalsIgnoreCase(gender)) {
            perMinute = (-55.0969 + 0.6309 * bpm + 0.1988 * weight + 0.2017 * age) / 4.184;
        } else if ("P".equalsIgnoreCase(gender) || "F".equalsIgnoreCase(gender)) {
            perMinute = (-20.4022 + 0.4472 * bpm - 0.1263 * weight + 0.0740 * age) / 4.184;
        } else {
            return new Rate("NO_PROFILE", null);
        }
        if (perMinute <= 0) return new Rate("UNAVAILABLE_RATE", null);
        return new Rate("KEYTEL", perMinute);
    }

    static Integer ageOf(LocalDate birthDate) {
        if (birthDate == null || birthDate.isAfter(LocalDate.now())) return null;
        return Period.between(birthDate, LocalDate.now()).getYears();
    }

}
