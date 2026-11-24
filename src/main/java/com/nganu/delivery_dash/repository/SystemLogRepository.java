package com.nganu.delivery_dash.repository;

import com.nganu.delivery_dash.entity.SystemLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SystemLogRepository extends JpaRepository<SystemLog, Long> {

    List<SystemLog> findAllByOrderByTimestampDesc(Pageable pageable);
}
