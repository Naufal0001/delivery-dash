package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.User;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.Period;

/**
 * Estimasi kalori bersepeda.
 *
 * 1) Jika rata-rata detak jantung (BPM) valid, umur & gender diketahui -> rumus Keytel dkk. (2005):
 *    Pria  : kcal/menit = (-55.0969 + 0.6309*HR + 0.1988*W + 0.2017*A) / 4.184
 *    Wanita: kcal/menit = (-20.4022 + 0.4472*HR - 0.1263*W + 0.0740*A) / 4.184
 *    (HR = BPM rata-rata, W = berat kg, A = umur tahun). Akurat untuk HR kira-kira 90-180.
 * 2) Selain itu -> metode MET (Compendium of Physical Activities, sepeda statis):
 *    kcal = MET x berat(kg) x durasi(jam), MET dipilih dari rata-rata RPM.
 */
@Service
public class CalorieService {

    static final double DEFAULT_WEIGHT_KG = 65.0;
    private static final int MIN_RELIABLE_HR = 90;
    private static final int MAX_RELIABLE_HR = 200;

    public double estimate(User user, Double weightKg, Double avgBpm, Double avgRpm, int durationSec) {
        if (durationSec <= 0) {
            return 0.0;
        }
        double weight = weightKg != null && weightKg > 0 ? weightKg
                : user != null && user.getWeightKg() != null && user.getWeightKg() > 0 ? user.getWeightKg()
                : DEFAULT_WEIGHT_KG;
        double minutes = durationSec / 60.0;
        Integer age = user == null ? null : ageOf(user.getBirthDate());
        String gender = user == null ? null : user.getGender();

        Double perMinute = null;
        if (avgBpm != null && avgBpm >= MIN_RELIABLE_HR && avgBpm <= MAX_RELIABLE_HR && age != null && gender != null) {
            if ("L".equalsIgnoreCase(gender) || "M".equalsIgnoreCase(gender)) {
                perMinute = (-55.0969 + 0.6309 * avgBpm + 0.1988 * weight + 0.2017 * age) / 4.184;
            } else if ("P".equalsIgnoreCase(gender) || "F".equalsIgnoreCase(gender)) {
                perMinute = (-20.4022 + 0.4472 * avgBpm - 0.1263 * weight + 0.0740 * age) / 4.184;
            }
        }
        if (perMinute == null || perMinute <= 0) {
            perMinute = metFromRpm(avgRpm) * weight / 60.0;
        }
        return round1(perMinute * minutes);
    }

    /** MET sepeda statis berdasarkan intensitas kayuhan. */
    static double metFromRpm(Double avgRpm) {
        if (avgRpm == null || avgRpm <= 0) return 2.0;   // nyaris diam / sensor tidak terbaca
        if (avgRpm < 50) return 3.5;                    // sangat ringan
        if (avgRpm < 70) return 5.0;                    // ringan-sedang
        if (avgRpm < 90) return 6.8;                    // sedang
        return 8.8;                                     // berat
    }

    static Integer ageOf(LocalDate birthDate) {
        if (birthDate == null || birthDate.isAfter(LocalDate.now())) return null;
        return Period.between(birthDate, LocalDate.now()).getYears();
    }

    static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
