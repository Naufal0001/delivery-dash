package com.nganu.delivery_dash.repository;

import com.nganu.delivery_dash.entity.ControlCommandLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ControlCommandLogRepository extends JpaRepository<ControlCommandLog, Long> {

    List<ControlCommandLog> findAllByOrderByCreatedAtDescCommandIdDesc(Pageable pageable);

    Optional<ControlCommandLog> findFirstByActuatorOrderByCreatedAtDescCommandIdDesc(String actuator);

    Optional<ControlCommandLog> findFirstByActuatorAndStatusOrderByCreatedAtDescCommandIdDesc(String actuator, String status);
}
