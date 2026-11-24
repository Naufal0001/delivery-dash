package com.nganu.delivery_dash.repository;

import com.nganu.delivery_dash.entity.SensorLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SensorLogRepository extends JpaRepository<SensorLog, Long> {

    /** Ringkasan statistik satu sesi, dihitung oleh database (tidak memuat semua baris ke memori). */
    interface SensorStats {
        Double getAvgBpm();
        Integer getMaxBpm();
        Double getAvgRpm();
        Double getMaxRpm();
        Long getPoints();
    }

    // Seluruh log sensor milik satu sesi, urut waktu (untuk grafik)
    List<SensorLog> findBySession_SessionIdOrderByRecordedAtAsc(Long sessionId);

    // Satu log terbaru saja (untuk polling live dashboard)
    Optional<SensorLog> findFirstBySession_SessionIdOrderByRecordedAtDescLogIdDesc(Long sessionId);

    long countBySession_SessionId(Long sessionId);

    @Query("""
            select avg(l.bpm) as avgBpm, max(l.bpm) as maxBpm,
                   avg(l.rpm) as avgRpm, max(l.rpm) as maxRpm, count(l) as points
            from SensorLog l where l.session.sessionId = :sessionId
            """)
    SensorStats statsForSession(@Param("sessionId") Long sessionId);

    // Waktu pembacaan valid terakhir (kosong jika belum pernah ada)
    @Query("select max(l.recordedAt) from SensorLog l where l.session.sessionId = :sessionId and l.isValid = true")
    Optional<LocalDateTime> findLastValidAt(@Param("sessionId") Long sessionId);
}
