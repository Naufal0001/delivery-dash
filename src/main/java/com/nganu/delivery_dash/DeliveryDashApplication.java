package com.nganu.delivery_dash;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.Clock;
import java.util.TimeZone;

@SpringBootApplication
@EnableScheduling
public class DeliveryDashApplication {

	public static void main(String[] args) {
		// Kunci zona waktu JVM agar LocalDateTime.now() konsisten di laptop/server mana pun
		// (selaras dengan app.timezone di application.properties).
		String zone = System.getenv().getOrDefault("APP_TIMEZONE", "Asia/Jakarta");
		TimeZone.setDefault(TimeZone.getTimeZone(zone));
		SpringApplication.run(DeliveryDashApplication.class, args);
	}

	@Bean
	public Clock clock() {
		return Clock.systemDefaultZone();
	}

}
