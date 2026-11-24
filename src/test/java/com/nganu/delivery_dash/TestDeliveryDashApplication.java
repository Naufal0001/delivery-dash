package com.nganu.delivery_dash;

import org.springframework.boot.SpringApplication;

/**
 * Menjalankan backend LENGKAP tanpa MySQL (database H2 in-memory, MQTT mati, data seeder otomatis).
 * Berguna untuk demo / mengembangkan frontend:  ./mvnw spring-boot:test-run
 * Data hilang setiap kali aplikasi dimatikan.
 */
public class TestDeliveryDashApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(DeliveryDashApplication.class);
        app.setAdditionalProfiles("test");
        app.run(args);
    }
}
