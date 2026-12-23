package com.nganu.delivery_dash;

import com.nganu.delivery_dash.dto.request.SessionEndRequest;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.service.CalorieService;
import com.nganu.delivery_dash.service.SessionService;
import com.nganu.delivery_dash.service.TelemetryService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static java.util.concurrent.TimeUnit.SECONDS;

@ActiveProfiles("test")
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:calorie_windows;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
        "telemetry.persist.min-interval-ms=2000",
        "telemetry.persist.flush-interval-ms=100"
})
class CalorieWindowIntegrationTest {
    @Autowired SessionService sessions;
    @Autowired SessionRepository rides;
    @Autowired UserRepository users;
    @Autowired CalorieService calories;
    @Autowired TelemetryService telemetry;

    private Session ride;
    private LocalDateTime start;

    @BeforeEach
    void setup() {
        var rider = users.findByEmail("ogi@anu.com").orElseThrow();
        start = LocalDateTime.now().minusMinutes(1).truncatedTo(ChronoUnit.MICROS);
        ride = sessions.startSession(rider, "test").session();
        ride.setStartTime(start);
        rides.save(ride);
    }

    @AfterEach
    void closeOpenRide() {
        if (ride != null && rides.findById(ride.getSessionId()).map(Session::getStatus)
                .filter(SessionService.ACTIVE::equals).isPresent()) finish();
    }

    private void send(int ms, String payload) {
        assertThat(telemetry.handlePayload(payload, start.plus(ms, ChronoUnit.MILLIS)))
                .isIn("saved", "buffered");
    }

    private double expected(double seconds) {
        double rate = calories.keytel(ride.getUser(), ride.getWeightKg(), 140).kcalPerMinute();
        return Math.round(rate * seconds / 60 * 10) / 10.0;
    }

    private Double finish() {
        var end = new SessionEndRequest();
        end.setDurationSec(60);
        end.setTotalScore(0);
        end.setDistanceM(0.0);
        return sessions.finishFromGame(ride.getSessionId(), end).getCaloriesKcal();
    }

    @Test
    void profileFallbackIsFrozenBeforeFirstInSessionWeight() {
        assertThat(ride.getWeightKg()).isEqualTo(ride.getUser().getWeightKg());
        send(0, "rpm=100,bpm=140,weight=90000");
        send(5000, "rpm=0,weight=92000");
        var resumed = sessions.startSession(ride.getUser(), "test");
        assertThat(resumed.resumed()).isTrue();
        assertThat(resumed.session().getWeightKg()).isEqualTo(65.0);
        assertThat(finish()).isEqualTo(expected(5));
    }

    @Test
    void preservesThresholdCrossingsEvenInsideOneWindow() {
        send(0, "rpm=99,bpm=140");
        send(500, "rpm=100");
        send(1500, "rpm=99");
        assertThat(finish()).isEqualTo(expected(1));
    }

    @Test
    void invalidPulseInTheMiddleOfAWindowPausesCalories() {
        send(0, "rpm=100,bpm=140");
        send(500, "link=0");
        send(1500, "bpm=140");
        send(2000, "rpm=0");
        assertThat(finish()).isEqualTo(expected(1));
    }

    @Test
    void separatePulseDoesNotApplyBeforeItsArrival() {
        send(0, "rpm=100");
        send(1000, "bpm=140");
        send(2000, "rpm=0");
        assertThat(finish()).isEqualTo(expected(1));
    }

    @Test
    void explicitRollerDisconnectPausesUntilNextReading() {
        send(0, "rpm=100,bpm=140");
        send(1000, "rpm=-1");
        send(3000, "rpm=100");
        send(4000, "rpm=0");
        assertThat(finish()).isEqualTo(expected(2));
    }

    @Test
    void lastWindowReachesDashboardWithoutAnotherPacket() {
        send(0, "rpm=100,bpm=140");
        telemetry.flushSession(ride.getSessionId());
        send(3000, "rpm=0");
        await().atMost(6, SECONDS).untilAsserted(() ->
                assertThat(sessions.buildLatestTelemetry(ride).get("caloriesKcal")).isEqualTo(expected(3)));
        assertThat(finish()).isEqualTo(expected(3));
    }

    @Test
    void countsOnlyUntilPulseExpiryAndDiscardsLongRollerGap() {
        send(0, "bpm=140");
        telemetry.flushSession(ride.getSessionId());
        send(8000, "rpm=100");
        telemetry.flushSession(ride.getSessionId());
        send(13000, "rpm=100,bpm=140");
        telemetry.flushSession(ride.getSessionId());
        send(24000, "rpm=100");
        assertThat(finish()).isEqualTo(expected(2));
    }
}
