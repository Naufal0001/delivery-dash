package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.repository.SensorLogRepository.RpmSample;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class RollerMotion {
    static final int MAX_ROLLER_RPM = 23200;
    private final double ratio;
    private final double circumference;
    private final Duration maxGap;

    public RollerMotion(@Value("${session.roller-ratio:23.2}") double ratio,
                        @Value("${session.wheel-circumference-m:2.086}") double circumference,
                        @Value("${session.max-rpm-gap-seconds:10}") int seconds) {
        if (!Double.isFinite(ratio) || ratio <= 0 || !Double.isFinite(circumference)
                || circumference <= 0 || seconds <= 0) {
            throw new IllegalArgumentException("Invalid roller calibration");
        }
        this.ratio = ratio;
        this.circumference = circumference;
        this.maxGap = Duration.ofSeconds(seconds);
    }

    Double wheelRpm(Double rollerRpm) {
        return rollerRpm == null ? null : rollerRpm / ratio;
    }

    double speedKmh(double rollerRpm) {
        return wheelRpm(rollerRpm) * circumference * 60 / 1000;
    }

    public double highRpmThreshold() {
        return 110 * ratio;
    }

    double intervalSeconds(RpmSample previous, RpmSample next) {
        if (previous == null) return 0;
        Duration gap = Duration.between(previous.time(), next.time());
        if (gap.isNegative() || gap.compareTo(maxGap) > 0) return 0;
        return gap.toNanos() / 1e9;
    }

    double metersBetween(RpmSample previous, RpmSample next) {
        return previous == null ? 0 : speedKmh(previous.rpm()) / 3.6 * intervalSeconds(previous, next);
    }
}
